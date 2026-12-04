// "One epoch, opened up": a few seconds of an EEG epoch drawn with dots,
// split into its five frequency bands, next to the relative band powers that
// the ISRUC project uses as features. The signal is SYNTHETIC and only
// illustrates each sleep stage.
//
// Same dot language as the rest of the site: Three.js points, cursor lens,
// dots spread over the page on scroll and regroup on the way up.

import * as THREE from "three";
import gsap from "gsap";

type Stage = "W" | "N1" | "N2" | "N3" | "REM";
const STAGES: Stage[] = ["W", "N1", "N2", "N3", "REM"];

// ---------- synthetic signal ----------
const FREQS = [
  [0.8, 1.6, 2.7], // delta
  [4.6, 5.8, 7.2], // theta
  [8.8, 10.1, 11.3], // alpha
  [12.6, 13.4, 14.2], // sigma
  [17, 21, 26], // beta
];
// amplitude of each band per stage, plus spindle and K-complex strength
const PARAMS: Record<Stage, { amp: number[]; spindle: number; kc: number }> = {
  W: { amp: [0.22, 0.28, 0.95, 0.12, 0.5], spindle: 0, kc: 0 },
  N1: { amp: [0.35, 0.85, 0.22, 0.1, 0.22], spindle: 0, kc: 0 },
  N2: { amp: [0.55, 0.45, 0.14, 0.18, 0.12], spindle: 1, kc: 1 },
  N3: { amp: [2.1, 0.38, 0.08, 0.07, 0.05], spindle: 0, kc: 0 },
  REM: { amp: [0.3, 0.7, 0.3, 0.07, 0.28], spindle: 0, kc: 0 },
};
const PHASES = FREQS.map((fs, b) => fs.map((_, i) => ((Math.sin((b + 1) * 12.9898 + i * 78.233) * 43758.5453) % 1) * Math.PI * 2));

const g = (x: number, m: number, s: number) => Math.exp(-((x - m) ** 2) / (2 * s * s));

// value of band b at time t, for interpolated parameters p
function band(b: number, t: number, p: { amp: number[]; spindle: number; kc: number }) {
  let v = 0;
  FREQS[b].forEach((f, i) => (v += Math.sin(2 * Math.PI * f * t + PHASES[b][i]) / 3));
  v *= p.amp[b];
  // slow amplitude modulation so the trace looks alive
  v *= 0.8 + 0.2 * Math.sin(t * 0.9 + b * 1.7);
  if (b === 3 && p.spindle > 0) {
    // spindle: ~1 s burst at 13.5 Hz, every 5 s
    const ph = ((t % 5) + 5) % 5;
    v += p.spindle * 0.75 * Math.sin(2 * Math.PI * 13.5 * t) * g(ph, 2.2, 0.32);
  }
  if (b === 0 && p.kc > 0) {
    // K-complex: sharp negative then positive wave, every 7 s
    const ph = ((t % 7) + 7) % 7;
    v += p.kc * (-1.7 * g(ph, 4.3, 0.12) + 1.0 * g(ph, 4.65, 0.2));
  }
  return v;
}

// relative band power over 30 s, computed from the synthetic signal itself
function relPower(p: { amp: number[]; spindle: number; kc: number }) {
  const fs = 100, n = 3000;
  const e = [0, 0, 0, 0, 0];
  for (let i = 0; i < n; i++) for (let b = 0; b < 5; b++) e[b] += band(b, i / fs, p) ** 2;
  const tot = e.reduce((a, c) => a + c, 0);
  return e.map((x) => x / tot);
}

// a few of the project's other features, from 30 s at 100 Hz
function features(p: { amp: number[]; spindle: number; kc: number }) {
  const fs = 100, n = 3000;
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) { let v = 0; for (let b = 0; b < 5; b++) v += band(b, i / fs, p); x[i] = v; }
  const mean = x.reduce((a, c) => a + c, 0) / n;
  const varx = x.reduce((a, c) => a + (c - mean) ** 2, 0) / n;
  const d1 = new Float64Array(n - 1), d2 = new Float64Array(n - 2);
  for (let i = 0; i < n - 1; i++) d1[i] = x[i + 1] - x[i];
  for (let i = 0; i < n - 2; i++) d2[i] = d1[i + 1] - d1[i];
  const v1 = d1.reduce((a, c) => a + c * c, 0) / d1.length;
  const v2 = d2.reduce((a, c) => a + c * c, 0) / d2.length;
  const mobility = Math.sqrt(v1 / varx);
  const complexity = Math.sqrt(v2 / v1) / mobility;
  let zc = 0;
  for (let i = 1; i < n; i++) if ((x[i - 1] - mean) * (x[i] - mean) < 0) zc++;
  // spectrum on a 0.25 Hz grid for SEF95
  const spec: number[] = [];
  for (let f = 0.25; f <= 40; f += 0.25) {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) { const a = 2 * Math.PI * f * (i / fs); re += x[i] * Math.cos(a); im -= x[i] * Math.sin(a); }
    spec.push(re * re + im * im);
  }
  const tot = spec.reduce((a, c) => a + c, 0);
  let acc = 0, sef = 0;
  for (let k = 0; k < spec.length; k++) { acc += spec[k]; if (acc >= 0.95 * tot) { sef = 0.25 * (k + 1); break; } }
  return {
    sef95: sef,
    mobilityHz: (mobility * fs) / (2 * Math.PI),
    complexity,
    zcr: zc / 30,
  };
}

const POWERS = Object.fromEntries(STAGES.map((s) => [s, relPower(PARAMS[s])])) as Record<Stage, number[]>;
const FEATS = Object.fromEntries(STAGES.map((s) => [s, features(PARAMS[s])])) as Record<Stage, ReturnType<typeof features>>;
// common amplitude scales, so stages can be compared (N3 really is bigger)
const RAW_MAX = 2.6, BAND_MAX = 2.2;

// ---------- shader ----------
const vertex = /* glsl */ `
  attribute float aKind;   // 0 raw trace, 1 band trace, 2 bar dot
  attribute float aBand;
  attribute float aRand;
  attribute float aAlpha;
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uPixelRatio;
  uniform float uMotion;
  uniform float uIntro;
  uniform float uSpread;
  uniform vec2 uViewport;
  uniform float uScrollPx;
  uniform float uSpreadStart;
  uniform float uDensity;
  uniform float uHiBand;
  uniform vec3 uPink;
  varying vec3 vColor;
  varying float vAlpha;

  float hash(float n) { return fract(sin(n) * 43758.5453); }

  void main() {
    float m = uMotion;
    vec2 world = position.xy;
    world.y += uScrollPx;

    float r2 = hash(aRand * 78.233 + 1.0);
    float r3 = hash(aRand * 12.989 + 7.0);
    float extra = max(0.0, uScrollPx - uSpreadStart);
    float spanY = uViewport.y * 1.15;
    vec2 target;
    target.x = (aRand - 0.5) * uViewport.x * 1.08;
    target.y = mod(r2 * spanY + extra * 0.18 * (0.3 + 0.7 * r3), spanY) - spanY * 0.5;
    target += 9.0 * vec2(sin(uTime * 0.31 + aRand * 50.0), cos(uTime * 0.27 + r2 * 40.0)) * m;
    float k = clamp(uSpread * 1.4 - hash(aRand * 31.7 + 3.0) * 0.4, 0.0, 1.0);
    k = k * k * (3.0 - 2.0 * k);
    world = mix(world, target, k);

    vec2 dm = world - uMouse;
    float md = length(dm);
    float near = smoothstep(mix(60.0, 110.0, k), 0.0, md);
    world += (dm / (md + 0.001)) * near * mix(4.0, 22.0, k) * m;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 0.0, 1.0);

    bool hi = uHiBand > -0.5 && abs(aBand - uHiBand) < 0.5;
    bool dim = uHiBand > -0.5 && !hi && aKind > 0.5;
    vec3 col;
    if (aKind < 0.5) col = uPink;
    else if (aKind < 1.5) col = hi ? mix(uPink, vec3(1.0), 0.35) : vec3(0.62);
    else col = hi ? mix(uPink, vec3(1.0), 0.3) : uPink * 0.85;
    col *= 1.0 + 0.6 * near;
    vColor = col;

    float a = aAlpha * (dim ? 0.28 : 1.0);
    vAlpha = a * mix(1.0, (0.3 + 0.2 * r3) * uDensity + 0.5 * near, k) * min(1.0, uIntro * 2.5);
    float s = (aKind < 0.5 ? 2.6 : aKind < 1.5 ? 2.1 : 3.2) * (hi ? 1.25 : 1.0) * (1.0 + 0.4 * near);
    s *= mix(1.0, 0.7 + 0.6 * r3, k);
    gl_PointSize = s * uPixelRatio;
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

interface Els {
  canvas: HTMLCanvasElement;
  stage: HTMLElement;
  stageButtons: NodeListOf<HTMLButtonElement>;
  stageText: HTMLElement;
  stageDescriptions: Record<string, string>;
  bandTriggers: NodeListOf<HTMLElement>; // [data-band="0..4"]
  bandText: HTMLElement;
  bandDescriptions: string[];
  percentLabels: NodeListOf<HTMLElement>; // [data-pct="0..4"]
  featureLabels: Record<string, HTMLElement>; // sef95, mobility, complexity, zcr
}

const N_TRACE = 1400;
const N_BAR = 64;
const WINDOW = 4; // seconds shown

export function initEpoch(els: Els) {
  const { canvas, stage } = els;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);

  // point layout: raw trace, 5 band traces, 5 bars
  const total = N_TRACE * 6 + N_BAR * 5;
  const pos = new Float32Array(total * 3);
  const aKind = new Float32Array(total);
  const aBand = new Float32Array(total).fill(-1);
  const aRand = new Float32Array(total);
  const aAlpha = new Float32Array(total).fill(1);
  for (let i = 0; i < total; i++) {
    const r = (Math.sin(i * 12.9898 + 2.3) * 43758.5453) % 1;
    aRand[i] = r < 0 ? r + 1 : r;
    if (i < N_TRACE) aKind[i] = 0;
    else if (i < N_TRACE * 6) { aKind[i] = 1; aBand[i] = Math.floor((i - N_TRACE) / N_TRACE); }
    else { aKind[i] = 2; aBand[i] = Math.floor((i - N_TRACE * 6) / N_BAR); }
  }
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3);
  const alphaAttr = new THREE.BufferAttribute(aAlpha, 1);
  geo.setAttribute("position", posAttr);
  geo.setAttribute("aKind", new THREE.BufferAttribute(aKind, 1));
  geo.setAttribute("aBand", new THREE.BufferAttribute(aBand, 1));
  geo.setAttribute("aRand", new THREE.BufferAttribute(aRand, 1));
  geo.setAttribute("aAlpha", alphaAttr);

  const uniforms = {
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector2(1e5, 1e5) },
    uPixelRatio: { value: 1 },
    uMotion: { value: reduced ? 0 : 1 },
    uIntro: { value: reduced ? 1 : 0 },
    uSpread: { value: reduced ? 0 : 1 },
    uViewport: { value: new THREE.Vector2(1, 1) },
    uScrollPx: { value: 0 },
    uSpreadStart: { value: 1 },
    uDensity: { value: 1 },
    uHiBand: { value: -1 },
    uPink: { value: new THREE.Color("#ff8fb4") },
  };
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms, transparent: true, depthTest: false }),
  );
  points.frustumCulled = false;
  scene.add(points);

  // ---------- geometry (stage-local px, recomputed on resize) ----------
  let W = 0, H = 0, sx0 = 0, sy0 = 0, sw = 0, sh = 0, stageBottom = 1;
  const geom = { x0: 0, x1: 0, rawY: 0, rawA: 0, rows: [] as number[], rowA: 0, barX: [] as number[], barBase: 0, barMax: 0 };
  function layout() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    uniforms.uPixelRatio.value = dpr;
    camera.left = -W / 2; camera.right = W / 2; camera.top = H / 2; camera.bottom = -H / 2;
    camera.updateProjectionMatrix();
    const r = stage.getBoundingClientRect();
    sx0 = r.left; sy0 = r.top + scrollY; sw = r.width; sh = r.height;
    stageBottom = sy0 + sh;
    const narrow = sw < 560;
    geom.x0 = narrow ? 64 : 92;
    geom.x1 = sw * (narrow ? 0.66 : 0.7);
    geom.rawY = sh * 0.1;
    geom.rawA = sh * 0.085;
    geom.rows = [0, 1, 2, 3, 4].map((k) => sh * (0.3 + k * 0.145));
    geom.rowA = sh * 0.052;
    const bx0 = sw * (narrow ? 0.72 : 0.76), bx1 = sw - 8;
    geom.barX = [0, 1, 2, 3, 4].map((k) => bx0 + ((k + 0.5) / 5) * (bx1 - bx0));
    geom.barBase = sh * 0.9;
    geom.barMax = sh * 0.76;
    uniforms.uViewport.value.set(W, H);
    uniforms.uSpreadStart.value = stageBottom;
    uniforms.uDensity.value = Math.min(1, Math.max(0.45, Math.sqrt((W * H) / (1280 * 800))));
    // labels
    stage.style.setProperty("--x0", `${geom.x0}px`);
    stage.querySelectorAll<HTMLElement>("[data-row]").forEach((el) => {
      const k = Number(el.dataset.row);
      el.style.top = `${k < 0 ? geom.rawY : geom.rows[k]}px`;
    });
    stage.querySelectorAll<HTMLElement>("[data-barlabel]").forEach((el) => {
      const k = Number(el.dataset.barlabel);
      el.style.left = `${geom.barX[k]}px`;
      el.style.top = `${geom.barBase + 10}px`;
    });
    els.percentLabels.forEach((el) => (el.style.left = `${geom.barX[Number(el.dataset.pct)]}px`));
    onScroll();
  }

  // ---------- stage state (parameters glide between stages) ----------
  const cur = { amp: [...PARAMS.N2.amp], spindle: PARAMS.N2.spindle, kc: PARAMS.N2.kc, pw: [...POWERS.N2] };
  const feat = { ...FEATS.N2 };
  let current: Stage = "N2";
  function setStage(s: Stage, animate = true) {
    current = s;
    els.stageButtons.forEach((b) => b.classList.toggle("is-on", b.dataset.stage === s));
    els.stageText.textContent = els.stageDescriptions[s];
    const d = animate && !reduced ? 0.9 : 0;
    const p = PARAMS[s];
    gsap.to(cur.amp, { ...Object.fromEntries(p.amp.map((v, i) => [i, v])), duration: d, ease: "power2.inOut" });
    gsap.to(cur.pw, { ...Object.fromEntries(POWERS[s].map((v, i) => [i, v])), duration: d, ease: "power2.inOut" });
    gsap.to(cur, { spindle: p.spindle, kc: p.kc, duration: d, ease: "power2.inOut" });
    gsap.to(feat, { ...FEATS[s], duration: d, ease: "power2.inOut" });
  }

  // auto-play through the stages until the visitor picks one
  let auto = !reduced;
  let autoTimer = 0;
  const nextAuto = () => {
    if (!auto) return;
    autoTimer = window.setTimeout(() => {
      if (!auto) return;
      setStage(STAGES[(STAGES.indexOf(current) + 1) % 5]);
      nextAuto();
    }, 4200);
  };
  els.stageButtons.forEach((b) =>
    b.addEventListener("click", () => {
      auto = false;
      clearTimeout(autoTimer);
      setStage(b.dataset.stage as Stage);
    }),
  );

  // band highlight
  const idleBand = els.bandText.textContent;
  els.bandTriggers.forEach((t) => {
    const k = Number(t.dataset.band);
    const on = () => { uniforms.uHiBand.value = k; els.bandText.textContent = els.bandDescriptions[k]; document.body.dataset.cursor = "grow"; };
    const off = () => { uniforms.uHiBand.value = -1; els.bandText.textContent = idleBand; document.body.dataset.cursor = ""; };
    t.addEventListener("pointerenter", on);
    t.addEventListener("pointerleave", off);
    t.addEventListener("focus", on);
    t.addEventListener("blur", off);
  });

  // ---------- input / scroll ----------
  let mx = -1, my = -1;
  addEventListener("pointermove", (e) => { mx = e.clientX; my = e.clientY; });
  document.documentElement.addEventListener("mouseleave", () => { mx = my = -1; });
  let scrollSpread = 0;
  function onScroll() {
    const start = stageBottom * 0.3;
    scrollSpread = reduced ? 0 : Math.min(1, Math.max(0, (scrollY - start) / (stageBottom * 0.6)));
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", layout);
  addEventListener("load", layout);
  layout();
  setStage("N2", false);
  nextAuto();

  // ---------- loop ----------
  const intro = { spread: reduced ? 0 : 1 };
  if (!reduced) {
    gsap.to(intro, { spread: 0, duration: 2.2, ease: "power3.inOut", delay: 0.15 });
    gsap.to(uniforms.uIntro, { value: 1, duration: 1.2, ease: "power2.out" });
  }
  let spread = intro.spread;
  const start = performance.now();
  const toWorld = (x: number, y: number, i: number) => {
    pos[i * 3] = sx0 + x - W / 2;
    pos[i * 3 + 1] = H / 2 - (sy0 + y);
  };

  function tick(now: number) {
    const t = (now - start) / 1000;
    const ts = reduced ? 0 : t * 0.5; // the trace scrolls at half speed
    uniforms.uTime.value = t;
    const target = Math.max(scrollSpread, intro.spread);
    spread += (target - spread) * (intro.spread > 0.001 ? 1 : 0.14);
    uniforms.uSpread.value = spread;
    uniforms.uScrollPx.value = reduced ? 0 : scrollY;
    if (mx >= 0) uniforms.uMouse.value.set(mx - W / 2, H / 2 - my);
    else uniforms.uMouse.value.set(1e5, 1e5);
    (stage.parentElement ?? stage).style.setProperty("--labels", String(Math.max(0, 1 - spread * 4)));

    // traces
    const span = geom.x1 - geom.x0;
    for (let j = 0; j < N_TRACE; j++) {
      const x = geom.x0 + (j / (N_TRACE - 1)) * span;
      const tt = ts + (j / (N_TRACE - 1)) * WINDOW;
      let raw = 0;
      for (let b = 0; b < 5; b++) {
        const v = band(b, tt, cur);
        raw += v;
        // gentle compression so small bands stay visible but stay small
        const yv = Math.sign(v) * Math.pow(Math.min(1, Math.abs(v) / BAND_MAX), 0.75);
        toWorld(x, geom.rows[b] - yv * geom.rowA, N_TRACE * (b + 1) + j);
      }
      const yr = Math.sign(raw) * Math.pow(Math.min(1, Math.abs(raw) / RAW_MAX), 0.85);
      toWorld(x, geom.rawY - yr * geom.rawA, j);
    }
    // bars: a column of dots per band, height = relative power
    for (let b = 0; b < 5; b++) {
      const n = cur.pw[b] * N_BAR;
      for (let k = 0; k < N_BAR; k++) {
        const i = N_TRACE * 6 + b * N_BAR + k;
        toWorld(geom.barX[b], geom.barBase - (k / (N_BAR - 1)) * geom.barMax, i);
        aAlpha[i] = Math.max(0, Math.min(1, n - k)); // partial top dot
      }
      els.percentLabels[b].textContent = `${Math.round(cur.pw[b] * 100)}%`;
      els.percentLabels[b].style.top = `${geom.barBase - cur.pw[b] * geom.barMax - 24}px`;
    }
    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
    els.featureLabels.sef95.textContent = `${feat.sef95.toFixed(1)} Hz`;
    els.featureLabels.mobility.textContent = `${feat.mobilityHz.toFixed(1)} Hz`;
    els.featureLabels.complexity.textContent = feat.complexity.toFixed(2);
    els.featureLabels.zcr.textContent = `${feat.zcr.toFixed(1)} /s`;

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// Static fallback without WebGL: draw the N2 epoch once on a 2D canvas.
export function drawStaticEpoch(canvas: HTMLCanvasElement, stage: HTMLElement) {
  const c2 = canvas.cloneNode() as HTMLCanvasElement;
  canvas.replaceWith(c2);
  const ctx = c2.getContext("2d");
  if (!ctx) return;
  const draw = () => {
    const r = stage.getBoundingClientRect();
    const w = r.width, h = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c2.style.cssText = `position:absolute;left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${w}px;height:${h}px`;
    c2.width = w * dpr; c2.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const p = PARAMS.N2;
    const x0 = w < 560 ? 64 : 92, x1 = w * (w < 560 ? 0.66 : 0.7);
    const rows = [0, 1, 2, 3, 4].map((k) => h * (0.3 + k * 0.145));
    for (let j = 0; j < N_TRACE; j++) {
      const x = x0 + (j / (N_TRACE - 1)) * (x1 - x0), tt = (j / (N_TRACE - 1)) * WINDOW;
      let raw = 0;
      ctx.fillStyle = "#9e9e9e";
      for (let b = 0; b < 5; b++) {
        const v = band(b, tt, p); raw += v;
        const yv = Math.sign(v) * Math.pow(Math.min(1, Math.abs(v) / BAND_MAX), 0.75);
        ctx.fillRect(x, rows[b] - yv * h * 0.052, 1.2, 1.2);
      }
      const yr = Math.sign(raw) * Math.pow(Math.min(1, Math.abs(raw) / RAW_MAX), 0.85);
      ctx.fillStyle = "#ff8fb4";
      ctx.fillRect(x, h * 0.1 - yr * h * 0.085, 1.6, 1.6);
    }
    const bx0 = w * (w < 560 ? 0.72 : 0.76), bx1 = w - 8;
    POWERS.N2.forEach((pw, b) => {
      const x = bx0 + ((b + 0.5) / 5) * (bx1 - bx0);
      ctx.fillStyle = "#ff8fb4";
      ctx.fillRect(x - 1.5, h * 0.9 - pw * h * 0.76, 3, pw * h * 0.76);
    });
  };
  draw();
  addEventListener("resize", draw);
}
