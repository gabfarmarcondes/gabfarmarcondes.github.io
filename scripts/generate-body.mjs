// Generates the dotted human body used in the hero.
// The body is described with signed distance functions (SDF): each part is a
// simple shape (ellipse, tapered capsule) and the parts are blended with a
// smooth union. Points are then spread inside the shape with Poisson disk
// sampling, and every point is tagged with the organ it belongs to.
//
// Output: src/data/body.json
//   points: [x, y, organ, edge, depth]  (organ 0 = body only)
//   organs: { id: { key, center, radius } }
//
// Run with: npm run body

import { writeFileSync, mkdirSync } from "node:fs";

// ---------- deterministic random ----------
let seed = 7;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

// ---------- SDF primitives ----------
const len = (x, y) => Math.hypot(x, y);

function ellipse(px, py, cx, cy, rx, ry) {
  const dx = (px - cx) / rx;
  const dy = (py - cy) / ry;
  return (len(dx, dy) - 1) * Math.min(rx, ry);
}

function cone(px, py, ax, ay, ra, bx, by, rb) {
  const vx = bx - ax, vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  const r = ra + (rb - ra) * t;
  return len(px - (ax + vx * t), py - (ay + vy * t)) - r;
}

function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

// ---------- body ----------
function limbs(x, y, s) {
  // s = +1 (viewer's right) or -1 (viewer's left)
  const X = x * s;
  let arm = cone(X, y, 0.215, 0.6, 0.048, 0.245, 0.33, 0.038);
  arm = smin(arm, cone(X, y, 0.245, 0.33, 0.037, 0.27, 0.08, 0.027), 0.02);
  arm = smin(arm, ellipse(X, y, 0.278, 0.01, 0.03, 0.056), 0.02);
  arm = smin(arm, ellipse(X, y, 0.2, 0.6, 0.06, 0.07), 0.02);

  let leg = cone(X, y, 0.083, 0.02, 0.074, 0.09, -0.48, 0.045);
  leg = smin(leg, cone(X, y, 0.09, -0.48, 0.045, 0.095, -0.92, 0.027), 0.02);
  leg = smin(leg, ellipse(X, y, 0.096, -0.6, 0.05, 0.12), 0.03);
  leg = smin(leg, ellipse(X, y, 0.112, -0.955, 0.05, 0.024), 0.02);
  return { arm, leg };
}

function body(x, y) {
  let d = ellipse(x, y, 0, 0.875, 0.095, 0.125); // head
  d = smin(d, cone(x, y, 0, 0.77, 0.042, 0, 0.66, 0.046), 0.03); // neck
  let torso = cone(x, y, -0.17, 0.625, 0.055, 0.17, 0.625, 0.055); // shoulders
  torso = smin(torso, ellipse(x, y, 0, 0.47, 0.175, 0.19), 0.05); // chest
  torso = smin(torso, ellipse(x, y, 0, 0.25, 0.135, 0.16), 0.08); // waist
  torso = smin(torso, ellipse(x, y, 0, 0.06, 0.16, 0.11), 0.08); // hips
  d = smin(d, torso, 0.04);
  for (const s of [-1, 1]) {
    const { arm, leg } = limbs(x, y, s);
    d = smin(d, arm, 0.025);
    d = smin(d, leg, 0.03);
  }
  return d;
}

// ---------- organs ----------
// Heart: classic implicit curve (x² + y² − 1)³ − x²y³ ≤ 0, scaled and tilted.
function heartInside(x, y) {
  const cx = 0.03, cy = 0.47, s = 0.05, a = -0.35;
  let dx = (x - cx) / s, dy = (y - cy) / s;
  const rx = dx * Math.cos(a) - dy * Math.sin(a);
  const ry = dx * Math.sin(a) + dy * Math.cos(a);
  const q = rx * rx + ry * ry - 1;
  return q * q * q - rx * rx * ry * ry * ry <= 0;
}

const ORGANS = {
  1: { key: "brain", center: [0, 0.9], radius: 0.08 },
  2: { key: "eyes", center: [0, 0.85], radius: 0.05 },
  3: { key: "muscles", center: [0, 0.765], radius: 0.05 },
  4: { key: "heart", center: [0.03, 0.47], radius: 0.06 },
  5: { key: "lungs", center: [0, 0.48], radius: 0.15 },
};

function organAt(x, y) {
  if (ellipse(x, y, 0, 0.9, 0.072, 0.066) < 0) return 1;
  if (len(x - 0.038, y - 0.85) < 0.017 || len(x + 0.038, y - 0.85) < 0.017) return 2;
  if (ellipse(x, y, 0, 0.768, 0.03, 0.013) < 0) return 3; // chin EMG
  if (ellipse(x, y, 0.104, -0.62, 0.024, 0.1) < 0) return 3; // tibialis EMG
  if (ellipse(x, y, -0.104, -0.62, 0.024, 0.1) < 0) return 3;
  if (heartInside(x, y)) return 4;
  if (ellipse(x, y, 0.082, 0.48, 0.062, 0.125) < 0) return 5;
  if (ellipse(x, y, -0.082, 0.48, 0.062, 0.125) < 0) return 5;
  return 0;
}

// ---------- Poisson disk sampling (Bridson) ----------
function poisson(r, accept, bbox) {
  const [x0, y0, x1, y1] = bbox;
  const cell = r / Math.SQRT2;
  const gw = Math.ceil((x1 - x0) / cell), gh = Math.ceil((y1 - y0) / cell);
  const grid = new Int32Array(gw * gh).fill(-1);
  const pts = [], active = [];
  const gi = (x, y) => Math.floor((y - y0) / cell) * gw + Math.floor((x - x0) / cell);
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
    grid[gi(x, y)] = pts.length - 1;
    active.push(pts.length - 1);
  };
  // seed several starting points so disconnected regions (eyes, legs) fill too
  for (let n = 0; n < 4000; n++) {
    const x = x0 + rand() * (x1 - x0), y = y0 + rand() * (y1 - y0);
    if (accept(x, y) && far(x, y)) add(x, y);
    while (active.length) {
      const ai = Math.floor(rand() * active.length);
      const [px, py] = pts[active[ai]];
      let found = false;
      for (let t = 0; t < 30; t++) {
        const ang = rand() * Math.PI * 2, rr = r * (1 + rand());
        const x = px + Math.cos(ang) * rr, y = py + Math.sin(ang) * rr;
        if (x < x0 || x >= x1 || y < y0 || y >= y1) continue;
        if (accept(x, y) && far(x, y)) { add(x, y); found = true; break; }
      }
      if (!found) active.splice(ai, 1);
    }
  }
  return pts;
}

const BBOX = [-0.36, -1.0, 0.36, 1.02];

// contour: dense scan of the boundary, then thinned
const contourRaw = [];
for (let y = BBOX[1]; y < BBOX[3]; y += 0.0018)
  for (let x = BBOX[0]; x < BBOX[2]; x += 0.0018) {
    const d = body(x, y);
    if (d < 0 && d > -0.0022) contourRaw.push([x, y]);
  }
const contour = [];
for (const p of contourRaw.sort(() => rand() - 0.5)) {
  if (contour.every((q) => len(q[0] - p[0], q[1] - p[1]) > 0.0095)) contour.push(p);
}
const nearContour = (x, y, r) => contour.some((q) => len(q[0] - x, q[1] - y) < r);

const interior = poisson(
  0.0125,
  (x, y) => body(x, y) < -0.006 && organAt(x, y) === 0 && !nearContour(x, y, 0.008),
  BBOX,
);
// small organs get denser sampling so they still read well when zoomed in
const organPts = [
  ...poisson(0.0088, (x, y) => body(x, y) < -0.003 && [1, 3, 5].includes(organAt(x, y)), BBOX),
  ...poisson(0.0062, (x, y) => body(x, y) < -0.003 && [2, 4].includes(organAt(x, y)), BBOX),
];

const depth = (x, y) => Math.max(0, Math.min(1, -body(x, y) / 0.08));
const r4 = (v) => Math.round(v * 10000) / 10000;
const out = [];
for (const [x, y] of contour) out.push([r4(x), r4(y), organAt(x, y), 1, 0]);
for (const [x, y] of interior) out.push([r4(x), r4(y), 0, 0, r4(depth(x, y))]);
for (const [x, y] of organPts) out.push([r4(x), r4(y), organAt(x, y), 0, r4(depth(x, y))]);

mkdirSync("src/data", { recursive: true });
writeFileSync("src/data/body.json", JSON.stringify({ points: out, organs: ORGANS }));
const count = {};
for (const p of out) count[p[2]] = (count[p[2]] || 0) + 1;
console.log(`points: ${out.length} (contour ${contour.length}, interior ${interior.length}, organs ${organPts.length})`, count);
