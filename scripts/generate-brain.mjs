// Generates the dotted brain (top view, nose up) used on the thesis page.
// Same idea as generate-body.mjs: shapes as signed distance functions,
// Poisson disk sampling inside them.
//
// Layout follows the international 10-20 system seen from above: the head
// outline passes through Fpz (front) and the ears; Cz is the vertex (center);
// C3 sits on the left, halfway between Cz and the left ear; M2/A2 are behind
// / on the right ear.
//
// Output: src/data/brain.json
//   points: [x, y, kind, shade]   kind 0 = brain, 1 = scalp outline, 2 = nose/ears
//   electrodes: { name: [x, y] }
//
// Run with: npm run brain

import { writeFileSync, mkdirSync } from "node:fs";

let seed = 11;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const len = Math.hypot;

function ellipse(px, py, cx, cy, rx, ry) {
  return (len((px - cx) / rx, (py - cy) / ry) - 1) * Math.min(rx, ry);
}

// overall brain outline seen from above: an oval, narrower at the front,
// split in two hemispheres by the longitudinal fissure (wider at both ends)
function oval(x, y) {
  const front = Math.max(0, y) / 0.86;
  const rx = 0.74 * (1 - 0.13 * front * front);
  return ellipse(x, y, 0, -0.02, rx, 0.86);
}

function fissureHalfWidth(y) {
  const t = Math.abs(y + 0.02) / 0.86; // 0 center, 1 ends
  return 0.016 + 0.05 * Math.pow(Math.max(0, t - 0.72) / 0.28, 2) + 0.004 * Math.sin(y * 17);
}

function brain(x, y) {
  const d = oval(x, y);
  const gap = Math.abs(x) - fissureHalfWidth(y); // < 0 inside the fissure
  return Math.max(d, -gap);
}

// sulci: thin wavy lines, running mostly from the midline outwards as in a
// top view; points on them are skipped so the folds read as gaps
function sulcus(x, y) {
  const ax = Math.abs(x);
  const phase = 12 * y + 3.2 * Math.sin(ax * 5.5 + y * 2.5) + 1.6 * Math.sin(ax * 12 - y * 6) + 0.6 * Math.sin(ax * 23 + y * 9);
  return Math.abs(Math.sin(phase));
}

function poisson(r, accept, [x0, y0, x1, y1]) {
  const cell = r / Math.SQRT2;
  const gw = Math.ceil((x1 - x0) / cell), gh = Math.ceil((y1 - y0) / cell);
  const grid = new Int32Array(gw * gh).fill(-1);
  const pts = [], active = [];
  const far = (x, y) => {
    const cx = Math.floor((x - x0) / cell), cy = Math.floor((y - y0) / cell);
    for (let j = Math.max(0, cy - 2); j <= Math.min(gh - 1, cy + 2); j++)
      for (let i = Math.max(0, cx - 2); i <= Math.min(gw - 1, cx + 2); i++) {
        const k = grid[j * gw + i];
        if (k >= 0 && len(pts[k][0] - x, pts[k][1] - y) < r) return false;
      }
    return true;
  };
  const add = (x, y) => {
    pts.push([x, y]);
    grid[Math.floor((y - y0) / cell) * gw + Math.floor((x - x0) / cell)] = pts.length - 1;
    active.push(pts.length - 1);
  };
  for (let n = 0; n < 3000; n++) {
    const x = x0 + rand() * (x1 - x0), y = y0 + rand() * (y1 - y0);
    if (accept(x, y) && far(x, y)) add(x, y);
    while (active.length) {
      const ai = Math.floor(rand() * active.length);
      const [px, py] = pts[active[ai]];
      let found = false;
      for (let t = 0; t < 30; t++) {
        const a = rand() * Math.PI * 2, rr = r * (1 + rand());
        const x = px + Math.cos(a) * rr, y = py + Math.sin(a) * rr;
        if (x < x0 || x >= x1 || y < y0 || y >= y1) continue;
        if (accept(x, y) && far(x, y)) { add(x, y); found = true; break; }
      }
      if (!found) active.splice(ai, 1);
    }
  }
  return pts;
}

const r4 = (v) => Math.round(v * 10000) / 10000;
const out = [];

// brain
const brainPts = poisson(0.0135, (x, y) => brain(x, y) < -0.006 && sulcus(x, y) > 0.2, [-0.9, -0.95, 0.9, 0.9]);
for (const [x, y] of brainPts) {
  const depth = Math.max(0, Math.min(1, -brain(x, y) / 0.1));
  // brighter on the crest of each gyrus, darker next to a sulcus
  const shade = 0.35 + 0.45 * Math.min(1, (sulcus(x, y) - 0.2) / 0.8) + 0.2 * depth;
  out.push([r4(x), r4(y), 0, r4(Math.max(0, Math.min(1, shade)))]);
}
// brain outline (crisp edge, like the body contour)
const edge = [];
for (let y = -0.95; y < 0.9; y += 0.002)
  for (let x = -0.9; x < 0.9; x += 0.002) {
    const d = brain(x, y);
    if (d < 0 && d > -0.0025) edge.push([x, y]);
  }
const kept = [];
for (const p of edge.sort(() => rand() - 0.5))
  if (kept.every((q) => len(q[0] - p[0], q[1] - p[1]) > 0.011)) kept.push(p);
for (const [x, y] of kept) out.push([r4(x), r4(y), 1, 1]);

// scalp: head circle through Fpz and the ears
const HEAD = 0.97;
for (let a = 0; a < Math.PI * 2; a += 0.024) out.push([r4(Math.cos(a) * HEAD), r4(Math.sin(a) * HEAD), 2, 0.7]);
// nose
for (let t = 0; t <= 1; t += 0.09) {
  out.push([r4(-0.1 + 0.1 * t), r4(HEAD - 0.005 + 0.13 * t), 2, 0.7]);
  out.push([r4(0.1 - 0.1 * t), r4(HEAD - 0.005 + 0.13 * t), 2, 0.7]);
}
// ears
for (const s of [-1, 1])
  for (let a = -1.25; a <= 1.25; a += 0.16)
    out.push([r4(s * (HEAD + 0.05 * Math.cos(a))), r4(0.17 * Math.sin(a) - 0.02), 2, 0.7]);

const electrodes = {
  Fpz: [0, 0.87],
  Cz: [0, 0],
  C3: [-0.42, 0],
  M2: [1.03, -0.19],
};

mkdirSync("src/data", { recursive: true });
writeFileSync("src/data/brain.json", JSON.stringify({ points: out, electrodes }));
const c = [0, 0, 0];
out.forEach((p) => c[p[2]]++);
console.log(`points: ${out.length} (brain ${c[0]}, outline ${c[1]}, head ${c[2]})`);
