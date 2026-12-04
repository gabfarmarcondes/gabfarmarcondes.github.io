// Coffee roast page: a big dotted bean that morphs between the four roast
// levels (dots coloured from one real photo per class), and smaller blurred
// beans of the four classes drifting in the background.

import * as THREE from "three";
import gsap from "gsap";
import beans from "../data/beans.json";

type Bean = { name: string; color: string; points: number[][] };
const CLASSES = beans.classes as Bean[];
const N = CLASSES[0].points.length;

const vertex = /* glsl */ `
  attribute vec2 aP0; attribute vec2 aP1; attribute vec2 aP2; attribute vec2 aP3;
  attribute vec3 aC0; attribute vec3 aC1; attribute vec3 aC2; attribute vec3 aC3;
  attribute float aRand;
  uniform float uFrom;
  uniform float uTo;
  uniform float uMix;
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
  varying vec3 vColor;
  varying float vAlpha;

  float hash(float n) { return fract(sin(n) * 43758.5453); }
  vec2 P(float i) { return i < 0.5 ? aP0 : i < 1.5 ? aP1 : i < 2.5 ? aP2 : aP3; }
  vec3 C(float i) { return i < 0.5 ? aC0 : i < 1.5 ? aC1 : i < 2.5 ? aC2 : aC3; }

  void main() {
    float m = uMotion;
    // staggered morph: each dot leaves at its own moment
    float t = clamp(uMix * 1.5 - hash(aRand * 17.3) * 0.5, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    vec2 p = mix(P(uFrom), P(uTo), t);
    // a little lift in the middle of the morph, like beans turning in a roaster
    p *= 1.0 + 0.08 * sin(3.14159 * t);
    // slow rotation / breathing
    float a = 0.08 * sin(uTime * 0.35) * m;
    p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p;
    p += 0.004 * vec2(sin(uTime * 1.3 + aRand * 40.0), cos(uTime * 1.1 + aRand * 31.0)) * m;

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
    world += (dm / (md + 0.001)) * near * mix(6.0, 22.0, k) * m;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 0.0, 1.0);
    vec3 col = mix(C(uFrom), C(uTo), t) / 255.0;
    col *= 1.12; // a touch brighter on black, keeping the roast colour
    vColor = col * (1.0 + 0.6 * near);
    vAlpha = mix(1.0, (0.3 + 0.2 * r3) * uDensity + 0.5 * near, k) * min(1.0, uIntro * 2.5);
    gl_PointSize = 5.2 * mix(1.0, 0.7 + 0.6 * r3, k) * (1.0 + 0.4 * near) * uPixelRatio * clamp(uScale / 260.0, 0.6, 1.2);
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
  buttons: NodeListOf<HTMLButtonElement>;
  classText: HTMLElement;
  descriptions: Record<string, string>;
}

export function initCoffee(els: Els) {
  const { canvas, stage } = els;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  CLASSES.forEach((c, k) => {
    const P = new Float32Array(N * 2), C = new Float32Array(N * 3);
    c.points.forEach(([x, y, r, g, b], i) => { P[i * 2] = x; P[i * 2 + 1] = y; C[i * 3] = r; C[i * 3 + 1] = g; C[i * 3 + 2] = b; });
    geo.setAttribute(`aP${k}`, new THREE.BufferAttribute(P, 2));
    geo.setAttribute(`aC${k}`, new THREE.BufferAttribute(C, 3));
  });
  const aRand = new Float32Array(N);
  for (let i = 0; i < N; i++) { const r = (Math.sin(i * 12.9898 + 9.7) * 43758.5453) % 1; aRand[i] = r < 0 ? r + 1 : r; }
  geo.setAttribute("aRand", new THREE.BufferAttribute(aRand, 1));

  const uniforms = {
    uFrom: { value: 0 }, uTo: { value: 0 }, uMix: { value: 1 },
    uTime: { value: 0 }, uScale: { value: 260 }, uOffset: { value: new THREE.Vector2() },
    uMouse: { value: new THREE.Vector2(1e5, 1e5) }, uPixelRatio: { value: 1 },
    uMotion: { value: reduced ? 0 : 1 }, uIntro: { value: reduced ? 1 : 0 }, uSpread: { value: reduced ? 0 : 1 },
    uViewport: { value: new THREE.Vector2(1, 1) }, uScrollPx: { value: 0 }, uSpreadStart: { value: 1 }, uDensity: { value: 1 },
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
    uniforms.uScale.value = Math.min(r.width, r.height) * 0.42;
    uniforms.uOffset.value.set(r.left + r.width / 2 - W / 2, H / 2 - (top + r.height / 2));
    uniforms.uViewport.value.set(W, H);
    uniforms.uSpreadStart.value = stageBottom;
    uniforms.uDensity.value = Math.min(1, Math.max(0.45, Math.sqrt((W * H) / (1280 * 800))));
    onScroll();
  }

  // ---------- roast level ----------
  let current = 0;
  function setClass(k: number, animate = true) {
    if (k === current && animate) return;
    uniforms.uFrom.value = current;
    uniforms.uTo.value = k;
    current = k;
    els.buttons.forEach((b) => b.classList.toggle("is-on", Number(b.dataset.k) === k));
    els.classText.textContent = els.descriptions[CLASSES[k].name];
    gsap.fromTo(uniforms.uMix, { value: animate && !reduced ? 0 : 1 }, { value: 1, duration: animate && !reduced ? 1.6 : 0, ease: "power2.inOut" });
  }
  let auto = !reduced, timer = 0;
  const loop = () => { if (!auto) return; timer = window.setTimeout(() => { if (!auto) return; setClass((current + 1) % 4); loop(); }, 3800); };
  els.buttons.forEach((b) => b.addEventListener("click", () => { auto = false; clearTimeout(timer); setClass(Number(b.dataset.k)); }));

  // ---------- input / scroll ----------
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
  setClass(0, false);
  els.buttons.forEach((b) => b.classList.toggle("is-on", Number(b.dataset.k) === 0));
  loop();

  const intro = { spread: reduced ? 0 : 1 };
  if (!reduced) {
    gsap.to(intro, { spread: 0, duration: 2.2, ease: "power3.inOut", delay: 0.1 });
    gsap.to(uniforms.uIntro, { value: 1, duration: 1.2, ease: "power2.out" });
  }
  let spread = intro.spread;
  const start = performance.now();
  function tick(now: number) {
    uniforms.uTime.value = (now - start) / 1000;
    const target = Math.max(scrollSpread, intro.spread);
    spread += (target - spread) * (intro.spread > 0.001 ? 1 : 0.14);
    uniforms.uSpread.value = spread;
    uniforms.uScrollPx.value = reduced ? 0 : scrollY;
    if (mx >= 0) uniforms.uMouse.value.set(mx - W / 2, H / 2 - my);
    else uniforms.uMouse.value.set(1e5, 1e5);
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// ---------- background: small blurred beans of the four classes ----------
export function initBeanField(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // one dotted sprite per class
  const SPR = 160;
  const sprites = CLASSES.map((c) => {
    const s = document.createElement("canvas");
    s.width = s.height = SPR;
    const g = s.getContext("2d")!;
    for (const [x, y, r, gg, b] of c.points) {
      g.fillStyle = `rgb(${Math.min(255, r * 1.25)},${Math.min(255, gg * 1.25)},${Math.min(255, b * 1.25)})`;
      g.beginPath();
      g.arc(SPR / 2 + x * SPR * 0.46, SPR / 2 - y * SPR * 0.46, 1.05, 0, Math.PI * 2);
      g.fill();
    }
    return s;
  });
  let w = 0, h = 0;
  type B = { x: number; y: number; s: number; a: number; va: number; vx: number; vy: number; k: number };
  let field: B[] = [];
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round(Math.min(26, (w * h) / 42000));
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    field = Array.from({ length: count }, (_, i) => ({
      x: rnd() * w, y: rnd() * h, s: 40 + rnd() * 80, a: rnd() * Math.PI * 2,
      va: (rnd() - 0.5) * 0.25, vx: (rnd() - 0.5) * 9, vy: -4 - rnd() * 8, k: i % 4,
    }));
  }
  let last = performance.now(), visible = true;
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, w, h);
    for (const b of field) {
      if (!reduced) {
        b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
        if (b.y < -b.s) { b.y = h + b.s; b.x = Math.random() * w; }
        if (b.x < -b.s) b.x = w + b.s; else if (b.x > w + b.s) b.x = -b.s;
      }
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a);
      ctx.globalAlpha = 0.35 + 0.4 * ((b.s - 40) / 80); // bigger = closer = brighter
      ctx.drawImage(sprites[b.k], -b.s / 2, -b.s / 2, b.s, b.s);
      ctx.restore();
    }
    if (visible && !reduced) requestAnimationFrame(frame);
  }
  resize();
  addEventListener("resize", resize);
  if (reduced) { frame(performance.now()); return; }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { last = performance.now(); requestAnimationFrame(frame); } }).observe(canvas);
}
