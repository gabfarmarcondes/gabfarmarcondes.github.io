// Dotted body for the Motor Imagery BCI page (same points as the home page).
// Highlights where the signals come from (EEG on the scalp, EOG at the eyes)
// and the four imagined movements the classifier decodes (left hand, right
// hand, both feet, tongue), each mapped to a direction in the game.

import * as THREE from "three";
import gsap from "gsap";
import body from "../data/body.json";
import { regionInfo, type RegionKey } from "../data/bci";

const KEYS: RegionKey[] = ["eeg", "eog", "lhand", "rhand", "feet", "tongue"];
// body coordinates are seen from the front: the subject's LEFT hand is on
// the viewer's right (x > 0)
const CENTERS: Record<RegionKey, [number, number]> = {
  eeg: [0, 0.9],
  eog: [0, 0.85],
  lhand: [0.278, 0.01],
  rhand: [-0.278, 0.01],
  feet: [0, -0.94],
  tongue: [0, 0.785],
};

function regionOf(x: number, y: number, organ: number): number {
  if (organ === 1) return 1; // brain → EEG
  if (organ === 2) return 2; // eyes → EOG
  if (Math.hypot(x - 0.278, (y - 0.01) * 0.7) < 0.062) return 3;
  if (Math.hypot(x + 0.278, (y - 0.01) * 0.7) < 0.062) return 4;
  if (y < -0.87) return 5;
  if (Math.hypot(x / 0.045, (y - 0.79) / 0.024) < 1) return 6;
  return 0;
}

const vertex = /* glsl */ `
  attribute float aRegion;
  attribute float aEdge;
  attribute float aRand;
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
  uniform float uHi[7];
  uniform vec3 uColors[7];
  uniform float uAnyHi;
  varying vec3 vColor;
  varying float vAlpha;

  float hash(float n) { return fract(sin(n) * 43758.5453); }

  void main() {
    float m = uMotion;
    int r = int(aRegion + 0.5);
    vec2 p = position.xy;
    p += 0.0016 * vec2(sin(uTime * 1.3 + aRand * 40.0), cos(uTime * 1.1 + aRand * 31.0)) * m;
    float h = uHi[r];
    // highlighted movement regions twitch slightly, like an imagined movement
    if (r >= 3) p += 0.004 * h * vec2(sin(uTime * 9.0 + aRand * 6.0), cos(uTime * 7.0 + aRand * 5.0)) * m;

    vec2 world = p * uScale + uOffset;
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
    float near = smoothstep(mix(70.0, 110.0, k), 0.0, md);
    world += (dm / (md + 0.001)) * near * mix(5.0, 22.0, k) * m;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 0.0, 1.0);

    vec3 base = vec3(mix(0.36, 0.62, position.z));
    if (aEdge > 0.5) base = vec3(0.86);
    vec3 col = base;
    if (r > 0) {
      col = mix(base, uColors[r], 0.72 + 0.28 * h);
      if (r == 1) col *= 0.85 + 0.3 * (0.5 + 0.5 * sin(uTime * (2.0 + aRand * 6.0) + aRand * 30.0)) * m;
    }
    col *= 1.0 + 0.6 * h + 0.7 * near;
    vColor = col;

    // when something is highlighted, everything else steps back a little
    float dimOthers = (r > 0 && h > 0.5) ? 1.0 : mix(1.0, 0.4, uAnyHi);
    vAlpha = dimOthers * mix(1.0, (0.3 + 0.2 * r3) * uDensity + 0.5 * near, k) * min(1.0, uIntro * 2.5);
    float s = (aEdge > 0.5 ? 2.8 : 2.5) * (r > 0 ? 1.2 : 1.0) * (1.0 + 0.5 * h) * (1.0 + 0.4 * near);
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
  labels: HTMLElement; // fixed layer for the region labels
  swap: HTMLElement; // .swap container (intro ↔ details)
  details: HTMLElement;
}

export function initMiBody(els: Els) {
  const { canvas, stage } = els;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);

  const pts = body.points as number[][];
  const n = pts.length;
  const pos = new Float32Array(n * 3);
  const aRegion = new Float32Array(n);
  const aEdge = new Float32Array(n);
  const aRand = new Float32Array(n);
  pts.forEach(([x, y, o, e, z], i) => {
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    aRegion[i] = regionOf(x, y, o);
    aEdge[i] = e;
    const r = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    aRand[i] = r < 0 ? r + 1 : r;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aRegion", new THREE.BufferAttribute(aRegion, 1));
  geo.setAttribute("aEdge", new THREE.BufferAttribute(aEdge, 1));
  geo.setAttribute("aRand", new THREE.BufferAttribute(aRand, 1));

  const colors = [new THREE.Color("#ffffff"), ...KEYS.map((k) => new THREE.Color(regionInfo[k].color))];
  const uniforms = {
    uTime: { value: 0 },
    uScale: { value: 300 },
    uOffset: { value: new THREE.Vector2() },
    uMouse: { value: new THREE.Vector2(1e5, 1e5) },
    uPixelRatio: { value: 1 },
    uMotion: { value: reduced ? 0 : 1 },
    uIntro: { value: reduced ? 1 : 0 },
    uSpread: { value: reduced ? 0 : 1 },
    uViewport: { value: new THREE.Vector2(1, 1) },
    uScrollPx: { value: 0 },
    uSpreadStart: { value: 1 },
    uDensity: { value: 1 },
    uHi: { value: [0, 0, 0, 0, 0, 0, 0] },
    uColors: { value: colors },
    uAnyHi: { value: 0 },
  };
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms, transparent: true, depthTest: false }),
  );
  points.frustumCulled = false;
  scene.add(points);

  // ---------- layout ----------
  let W = 0, H = 0, cx = 0, cy = 0, scale = 1, stageBottom = 1;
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
    cx = r.left + r.width / 2;
    cy = top + r.height / 2;
    scale = Math.min(r.height / 2.15, r.width / 1.1);
    stageBottom = top + r.height;
    uniforms.uScale.value = scale;
    uniforms.uOffset.value.set(cx - W / 2, H / 2 - cy - 0.02 * scale);
    uniforms.uViewport.value.set(W, H);
    uniforms.uSpreadStart.value = stageBottom;
    uniforms.uDensity.value = Math.min(1, Math.max(0.45, Math.sqrt((W * H) / (1280 * 800))));
    onScroll();
  }
  const toScreen = (bx: number, by: number) => ({ x: cx + bx * scale, y: cy - (by - 0.02) * scale - scrollY });

  // ---------- labels ----------
  // where each label sits relative to its region, in px
  const OFFSET: Record<RegionKey, [number, number, string]> = {
    eeg: [-1, -0.55, "left"],
    eog: [-1, 0.25, "left"],
    tongue: [1, 0.6, "right"],
    lhand: [1, 0, "right"],
    rhand: [-1, 0, "left"],
    feet: [1, 0.4, "right"],
  };
  const labelEls = new Map<RegionKey, HTMLButtonElement>();
  for (const k of KEYS) {
    const info = regionInfo[k];
    const b = document.createElement("button");
    b.className = `rlabel mono side-${OFFSET[k][2]}`;
    b.dataset.region = k;
    b.style.setProperty("--c", info.color);
    b.innerHTML = `${info.arrow ? `<i>${info.arrow}</i>` : ""}<b>${info.label}</b><small>${info.tag}</small>`;
    els.labels.appendChild(b);
    labelEls.set(k, b);
  }

  // ---------- hover ----------
  const hiTarget = [0, 0, 0, 0, 0, 0, 0];
  let active: RegionKey | null = null;
  function setActive(k: RegionKey | null) {
    if (k === active) return;
    active = k;
    hiTarget.fill(0);
    labelEls.forEach((el, key) => el.classList.toggle("is-on", key === k));
    els.swap.classList.toggle("is-detail", !!k);
    document.body.dataset.cursor = k ? "grow" : "";
    if (!k) return;
    hiTarget[KEYS.indexOf(k) + 1] = 1;
    const info = regionInfo[k];
    els.details.style.setProperty("--c", info.color);
    els.details.innerHTML = `<p class="d-kicker mono">${info.arrow ? info.arrow + " " : ""}${info.tag}</p><p class="d-title">${info.label}</p><p class="d-text">${info.text}</p>`;
  }
  labelEls.forEach((el, k) => {
    el.addEventListener("pointerenter", () => setActive(k));
    el.addEventListener("pointerleave", () => setActive(null));
    el.addEventListener("focus", () => setActive(k));
    el.addEventListener("blur", () => setActive(null));
  });

  // the regions themselves react too (nearest region center to the cursor)
  let mx = -1, my = -1, overLabel = false;
  els.labels.addEventListener("pointerover", () => (overLabel = true));
  els.labels.addEventListener("pointerout", () => (overLabel = false));
  addEventListener("pointermove", (e) => {
    mx = e.clientX; my = e.clientY;
    if (overLabel || uniforms.uSpread.value > 0.02) return;
    let best: RegionKey | null = null, bd = 28;
    for (const k of KEYS) {
      if (k === "feet") {
        // both feet
        for (const fx of [-0.11, 0.11]) {
          const s = toScreen(fx, -0.94);
          const d = Math.hypot(s.x - mx, s.y - my);
          if (d < bd) { bd = d; best = k; }
        }
        continue;
      }
      const s = toScreen(...CENTERS[k]);
      const d = Math.hypot(s.x - mx, s.y - my);
      const lim = k === "eeg" ? 34 : 22;
      if (d < Math.min(bd, lim)) { bd = d; best = k; }
    }
    setActive(best);
  });
  document.documentElement.addEventListener("mouseleave", () => { mx = my = -1; setActive(null); });

  // ---------- scroll ----------
  let scrollSpread = 0;
  function onScroll() {
    const start = stageBottom * 0.35;
    scrollSpread = reduced ? 0 : Math.min(1, Math.max(0, (scrollY - start) / (stageBottom * 0.6)));
    if (scrollSpread > 0.05) setActive(null);
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", layout);
  addEventListener("load", layout);
  layout();

  // ---------- loop ----------
  const intro = { spread: reduced ? 0 : 1 };
  if (!reduced) {
    gsap.to(intro, { spread: 0, duration: 2.4, ease: "power3.inOut", delay: 0.15 });
    gsap.to(uniforms.uIntro, { value: 1, duration: 1.2, ease: "power2.out" });
  }
  let spread = intro.spread;
  const start = performance.now();
  function tick(now: number) {
    const t = (now - start) / 1000;
    uniforms.uTime.value = t;
    const target = Math.max(scrollSpread, intro.spread);
    spread += (target - spread) * (intro.spread > 0.001 ? 1 : 0.14);
    uniforms.uSpread.value = spread;
    uniforms.uScrollPx.value = reduced ? 0 : scrollY;
    for (let i = 0; i < 7; i++) uniforms.uHi.value[i] += (hiTarget[i] - uniforms.uHi.value[i]) * 0.12;
    uniforms.uAnyHi.value += ((active ? 1 : 0) - uniforms.uAnyHi.value) * 0.12;
    if (mx >= 0) uniforms.uMouse.value.set(mx - W / 2, H / 2 - my);
    else uniforms.uMouse.value.set(1e5, 1e5);

    const vis = Math.max(0, 1 - spread * 5);
    els.labels.style.opacity = String(vis);
    els.labels.style.visibility = vis > 0.01 ? "visible" : "hidden";
    const gap = Math.max(26, scale * 0.12);
    for (const k of KEYS) {
      const [dir, dy] = OFFSET[k];
      const c = CENTERS[k];
      const s = toScreen(k === "feet" ? 0.12 : c[0], c[1]);
      const el = labelEls.get(k)!;
      const g = k === "tongue" ? gap + scale * 0.18 : gap;
      // keep labels on screen on narrow viewports
      const x = Math.max(6, Math.min(W - el.offsetWidth - 6, dir > 0 ? s.x + g : s.x - g - el.offsetWidth));
      el.style.transform = `translate(${x}px, ${s.y - el.offsetHeight / 2 + dy * 40}px)`;
    }
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
