// Wind capacity factor page: a dotted wind turbine whose rotor turns with the
// real daily wind of Northeast Brazil (replayed day by day), and blurred wind
// gusts that curl across the background.

import * as THREE from "three";
import gsap from "gsap";
import data from "../data/wind.json";

export const DAYS = data.fc.length;
export const START = new Date(data.start + "T12:00:00");
export const windOf = (i: number) => data.wind[i] / 100; // m/s
export const fcOf = (i: number) => data.fc[i] / 1000; // 0..1

// ---------- turbine geometry (front view, y up, hub at HUB) ----------
const HUB = 0.45;
const BLADE = 0.54;

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

function buildTurbine() {
  const r = rng(11);
  const pos: number[] = [], kind: number[] = [], blade: number[] = [];
  const add = (x: number, y: number, k: number, b = 0) => { pos.push(x, y); kind.push(k); blade.push(b); };

  // tower: tapered, with a little shading so it reads as a cylinder
  for (let n = 0; n < 1150; ) {
    const y = -1 + r() * (HUB + 1);
    const t = (y + 1) / (HUB + 1);
    const hw = 0.032 - 0.016 * t;
    const x = (r() * 2 - 1) * hw;
    if (Math.abs(x) / hw > 0.7 && r() < 0.35) continue; // fewer dots at the edges
    add(x, y, 0); n++;
  }
  // nacelle peeking behind the hub
  for (let n = 0; n < 170; n++) add((r() * 2 - 1) * 0.05, HUB - 0.03 + r() * 0.055, 0);
  // hub (spinner)
  for (let n = 0; n < 240; ) {
    const x = (r() * 2 - 1) * 0.04, y = (r() * 2 - 1) * 0.04;
    if (x * x + y * y > 0.04 * 0.04) continue;
    add(x, y, 2, 1); n++;
  }
  // three blades: chord widest near the root, thin at the tip, trailing edge bulges
  for (let k = 0; k < 3; k++) {
    const a = (k * 2 * Math.PI) / 3 + Math.PI / 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    for (let n = 0; n < 1100; ) {
      const s = 0.035 + Math.pow(r(), 0.85) * (BLADE - 0.035); // radial position
      const u = (s - 0.035) / (BLADE - 0.035);
      const chord = 0.016 + 0.065 * Math.pow(1 - u, 1.3) * Math.min(1, u * 7 + 0.4);
      const c = -0.25 * chord + r() * chord; // across the blade
      if (r() > 0.55 + 0.45 * (1 - u * 0.4)) continue;
      add(s * ca - c * sa, s * sa + c * ca, 1, 1); n++;
    }
  }
  // ground: a faint line of dots at the base
  for (let n = 0; n < 260; n++) {
    const x = (r() * 2 - 1) * 0.75;
    add(x, -1 - Math.abs(r() - 0.5) * 0.015 * (1 + Math.abs(x) * 2), 3);
  }
  return { pos: new Float32Array(pos), kind: new Float32Array(kind), blade: new Float32Array(blade), n: kind.length };
}

const vertex = /* glsl */ `
  attribute float aKind;
  attribute float aBlade;
  attribute float aRand;
  uniform float uAngle;
  uniform float uHub;
  uniform float uTime;
  uniform float uScale;
  uniform vec2 uOffset;
  uniform vec2 uMouse;
  uniform float uPixelRatio;
  uniform float uMotion;
  uniform float uIntro;
  uniform float uSpread;
  uniform vec2 uViewport;
  uniform float uScrollPx;
  uniform float uSpreadStart;
  uniform float uDensity;
  uniform vec3 uAccent;
  varying vec3 vColor;
  varying float vAlpha;

  float hash(float n) { return fract(sin(n) * 43758.5453); }

  void main() {
    float m = uMotion;
    vec2 p = position.xy;
    if (aBlade > 0.5) {
      float c = cos(uAngle), s = sin(uAngle);
      p = mat2(c, s, -s, c) * p;
      p.y += uHub;
    }
    p += 0.003 * vec2(sin(uTime * 1.3 + aRand * 40.0), cos(uTime * 1.1 + aRand * 31.0)) * m;

    vec2 world = p * uScale + uOffset;
    world.y += uScrollPx;

    float r2 = hash(aRand * 78.233 + 1.0);
    float r3 = hash(aRand * 12.989 + 7.0);
    float extra = max(0.0, uScrollPx - uSpreadStart);
    float spanY = uViewport.y * 1.15;
    vec2 target;
    target.x = (aRand - 0.5) * uViewport.x * 1.08;
    target.y = mod(r2 * spanY + extra * 0.18 * (0.3 + 0.7 * r3), spanY) - spanY * 0.5;
    // spread dots drift sideways, like being carried by the wind
    target.x = mod(target.x + uViewport.x * 0.54 + uTime * (6.0 + 14.0 * r3) * m, uViewport.x * 1.08) - uViewport.x * 0.54;
    target += 9.0 * vec2(sin(uTime * 0.31 + aRand * 50.0), cos(uTime * 0.27 + r2 * 40.0)) * m;
    float k = clamp(uSpread * 1.4 - hash(aRand * 31.7 + 3.0) * 0.4, 0.0, 1.0);
    k = k * k * (3.0 - 2.0 * k);
    world = mix(world, target, k);

    vec2 dm = world - uMouse;
    float md = length(dm);
    float near = smoothstep(mix(70.0, 110.0, k), 0.0, md);
    world += (dm / (md + 0.001)) * near * mix(6.0, 22.0, k) * m;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 0.0, 1.0);

    vec3 base = vec3(0.86, 0.9, 0.93);
    float tip = aKind == 1.0 ? smoothstep(0.25, 0.54, length(position.xy)) : 0.0;
    vec3 col = mix(base, uAccent, tip * 0.6);
    if (aKind == 0.0) col *= 0.78 + 0.22 * (1.0 - abs(position.x) / 0.032); // tower shading
    if (aKind == 2.0) col = mix(base, uAccent, 0.35);
    if (aKind == 3.0) col = base * 0.55;
    vColor = col * (1.0 + 0.6 * near);
    float a = aKind == 3.0 ? 0.6 : 1.0;
    vAlpha = mix(a, (0.3 + 0.2 * r3) * uDensity + 0.5 * near, k) * min(1.0, uIntro * 2.5);
    gl_PointSize = 3.4 * mix(1.0, 0.7 + 0.6 * r3, k) * (1.0 + 0.4 * near) * uPixelRatio * clamp(uScale / 300.0, 0.6, 1.15);
  }
`;

const fragment = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.22, d);
    if (a * vAlpha < 0.01) discard;
    gl_FragColor = vec4(vColor, a * vAlpha);
  }
`;

// shared wind state: the page's replay sets it, the rotor and the gusts read it
export const wind = { ms: windOf(0), day: 0 };

export function initTurbine(canvas: HTMLCanvasElement, stage: HTMLElement) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);

  const t = buildTurbine();
  const geo = new THREE.BufferGeometry();
  const P = new Float32Array(t.n * 3);
  for (let i = 0; i < t.n; i++) { P[i * 3] = t.pos[i * 2]; P[i * 3 + 1] = t.pos[i * 2 + 1]; }
  geo.setAttribute("position", new THREE.BufferAttribute(P, 3));
  geo.setAttribute("aKind", new THREE.BufferAttribute(t.kind, 1));
  geo.setAttribute("aBlade", new THREE.BufferAttribute(t.blade, 1));
  const aRand = new Float32Array(t.n);
  for (let i = 0; i < t.n; i++) { const r = (Math.sin(i * 12.9898 + 9.7) * 43758.5453) % 1; aRand[i] = r < 0 ? r + 1 : r; }
  geo.setAttribute("aRand", new THREE.BufferAttribute(aRand, 1));

  const uniforms = {
    uAngle: { value: 0 }, uHub: { value: HUB },
    uTime: { value: 0 }, uScale: { value: 300 }, uOffset: { value: new THREE.Vector2() },
    uMouse: { value: new THREE.Vector2(1e5, 1e5) }, uPixelRatio: { value: 1 },
    uMotion: { value: reduced ? 0 : 1 }, uIntro: { value: reduced ? 1 : 0 }, uSpread: { value: reduced ? 0 : 1 },
    uViewport: { value: new THREE.Vector2(1, 1) }, uScrollPx: { value: 0 }, uSpreadStart: { value: 1 }, uDensity: { value: 1 },
    uAccent: { value: new THREE.Color("#7fd3ff") },
  };
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms, transparent: true, depthTest: false }),
  );
  points.frustumCulled = false;
  scene.add(points);

  let W = 0, H = 0, stageBottom = 1;
  function layout() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    uniforms.uPixelRatio.value = dpr;
    camera.left = -W / 2; camera.right = W / 2; camera.top = H / 2; camera.bottom = -H / 2;
    camera.updateProjectionMatrix();
    const r = stage.getBoundingClientRect();
    const top = r.top + scrollY;
    stageBottom = top + r.height;
    // figure spans y in [-1, ~1] and x in [-0.55, 0.55]
    uniforms.uScale.value = Math.min(r.height * 0.49, r.width * 0.85);
    uniforms.uOffset.value.set(r.left + r.width / 2 - W / 2, H / 2 - (top + r.height / 2));
    uniforms.uViewport.value.set(W, H);
    uniforms.uSpreadStart.value = stageBottom;
    uniforms.uDensity.value = Math.min(1, Math.max(0.45, Math.sqrt((W * H) / (1280 * 800))));
    onScroll();
  }

  let mx = -1, my = -1;
  addEventListener("pointermove", (e) => { mx = e.clientX; my = e.clientY; });
  document.documentElement.addEventListener("mouseleave", () => { mx = my = -1; });
  let scrollSpread = 0;
  function onScroll() {
    const start = stageBottom * 0.35;
    scrollSpread = reduced ? 0 : Math.min(1, Math.max(0, (scrollY - start) / (stageBottom * 0.6)));
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", layout);
  addEventListener("load", layout);
  layout();

  const intro = { spread: reduced ? 0 : 1 };
  if (!reduced) {
    gsap.to(intro, { spread: 0, duration: 2.2, ease: "power3.inOut", delay: 0.1 });
    gsap.to(uniforms.uIntro, { value: 1, duration: 1.2, ease: "power2.out" });
  }
  let spread = intro.spread, omega = 0, last = performance.now();
  const start = performance.now();
  function tick(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    uniforms.uTime.value = (now - start) / 1000;
    // rotor speed follows the day's wind (rad/s ~ 0.3 x m/s), eased so it never jumps
    const target = reduced ? 0 : wind.ms * 0.3;
    omega += (target - omega) * Math.min(1, dt * 1.5);
    uniforms.uAngle.value -= omega * dt;
    const goal = Math.max(scrollSpread, intro.spread);
    spread += (goal - spread) * (intro.spread > 0.001 ? 1 : 0.14);
    uniforms.uSpread.value = spread;
    uniforms.uScrollPx.value = reduced ? 0 : scrollY;
    if (mx >= 0) uniforms.uMouse.value.set(mx - W / 2, H / 2 - my);
    else uniforms.uMouse.value.set(1e5, 1e5);
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// ---------- background: curling gusts, drawn as travelling strokes ----------
type Gust = { strands: Float32Array[]; len: number; head: number; speed: number; tail: number; wait: number; alpha: number; width: number };

export function initGusts(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0, h = 0;
  let gusts: Gust[] = [];

  function makeGust(): Gust {
    const y0 = h * (0.08 + Math.random() * 0.84);
    const amp = 12 + Math.random() * h * 0.06;
    const lambda = w * (0.35 + Math.random() * 0.45);
    const phase = Math.random() * Math.PI * 2;
    const x0 = -w * 0.15 - Math.random() * w * 0.2;
    const x1 = w * (0.45 + Math.random() * 0.65);
    const pts: number[] = [];
    for (let x = x0; x <= x1; x += 6) pts.push(x, y0 + amp * Math.sin((2 * Math.PI * x) / lambda + phase));
    // finish with a curl that turns towards the side the wave was heading
    const n = pts.length;
    let dx = pts[n - 2] - pts[n - 4], dy = pts[n - 1] - pts[n - 3];
    const dl = Math.hypot(dx, dy); dx /= dl; dy /= dl;
    const dir = dy > 0 ? 1 : -1; // turn upwards if going down, and vice versa
    const R = 14 + Math.random() * 26;
    const cx = pts[n - 2] - dy * R * -dir, cy = pts[n - 1] + dx * R * -dir;
    let a0 = Math.atan2(pts[n - 1] - cy, pts[n - 2] - cx);
    const turns = 1.1 + Math.random() * 0.5;
    for (let s = 1; s <= 60; s++) {
      const f = s / 60, a = a0 - dir * f * turns * 2 * Math.PI, rr = R * (1 - 0.8 * f);
      pts.push(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
    }
    // 1-3 parallel strands, offset along the normal
    const count = 1 + Math.floor(Math.random() * 4);
    const strands: Float32Array[] = [];
    for (let k = 0; k < count; k++) {
      const off = (k - (count - 1) / 2) * (5 + Math.random() * 3);
      const s = new Float32Array(pts.length);
      for (let i = 0; i < pts.length; i += 2) {
        const j = Math.min(i + 2, pts.length - 2), q = Math.max(i - 2, 0);
        let nx = -(pts[j + 1] - pts[q + 1]), ny = pts[j] - pts[q];
        const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        const fade = Math.min(1, (pts.length - i) / 60); // strands converge into the curl
        s[i] = pts[i] + nx * off * fade; s[i + 1] = pts[i + 1] + ny * off * fade;
      }
      strands.push(s);
    }
    const len = pts.length / 2;
    return { strands, len, head: 0, speed: 0.8 + Math.random() * 0.6, tail: len * (0.25 + Math.random() * 0.2), wait: Math.random() * 3, alpha: 0.35 + Math.random() * 0.45, width: 0.8 + Math.random() * 0.9 };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(14, Math.max(6, (w * h) / 95000)));
    gusts = Array.from({ length: count }, makeGust);
    if (reduced) gusts.forEach((g) => (g.head = g.len * 0.85));
  }

  function draw(g: Gust, fade: number) {
    const a = Math.max(0, Math.floor(g.head - g.tail)), b = Math.min(g.len - 1, Math.floor(g.head));
    if (b - a < 2) return;
    const CH = 14; // draw in chunks so the tail fades and thins
    ctx.lineCap = "round";
    for (const s of g.strands) {
      for (let c = 0; c < CH; c++) {
        const i0 = a + Math.floor(((b - a) * c) / CH), i1 = a + Math.floor(((b - a) * (c + 1)) / CH);
        if (i1 <= i0) continue;
        const f = (c + 1) / CH;
        ctx.strokeStyle = `rgba(215, 236, 248, ${g.alpha * f * f * fade})`;
        ctx.lineWidth = g.width * (0.4 + 0.6 * f);
        ctx.beginPath();
        ctx.moveTo(s[i0 * 2], s[i0 * 2 + 1]);
        for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(s[i * 2], s[i * 2 + 1]);
        ctx.stroke();
      }
    }
  }

  let last = performance.now(), fade = 1;
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, w, h);
    // calmer in the reading part of the page
    const goal = scrollY > innerHeight * 0.6 ? 0.55 : 1;
    fade += (goal - fade) * Math.min(1, dt * 2);
    const pace = 0.45 + wind.ms / 8; // gusts move faster on windy days
    for (let i = 0; i < gusts.length; i++) {
      const g = gusts[i];
      if (!reduced) {
        if (g.wait > 0) { g.wait -= dt; continue; }
        g.head += g.speed * pace * 60 * dt;
        if (g.head - g.tail > g.len) { gusts[i] = makeGust(); continue; }
      }
      draw(g, fade);
    }
    if (!reduced) requestAnimationFrame(frame);
  }
  resize();
  addEventListener("resize", resize);
  requestAnimationFrame(frame);
}
