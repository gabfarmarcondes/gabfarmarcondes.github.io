// "Detecting Burnout via EEG" hero: a dotted head seen from above, coloured
// like a beta-power topomap, the 14 Emotiv channels, a thermometer that fills
// with mental load and bursts into sparks under high workload, and the
// frequencies the model actually attended to (time-averaged Grad-CAM).
//
// The rest/workload switch and the thermometer are illustrative; the channel
// values and the attention profile are approximate readings of the
// repository's figures.

import * as THREE from "three";
import gsap from "gsap";
import { channels, attention } from "../data/burnout";

const vertex = /* glsl */ `
  attribute float aKind;   // 0 head fill, 1 head outline, 2 tube, 3 mercury, 4 spark, 5 attention
  attribute float aHeat;   // 0..1 (head: interpolated beta; attention: value)
  attribute float aRand;
  attribute float aLevel;  // mercury: height fraction; attention: dot fraction in its column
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
  uniform float uLoad;     // 0 rest .. 1 workload
  uniform float uFill;     // mercury level 0..1
  uniform vec2 uTop;       // world position of the top of the tube
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;

  float hash(float n) { return fract(sin(n) * 43758.5453); }

  vec3 heatColor(float h) {
    // dark red -> red -> orange -> pale yellow
    vec3 a = vec3(0.35, 0.04, 0.05), b = vec3(1.0, 0.22, 0.2), c = vec3(1.0, 0.55, 0.25), d = vec3(1.0, 0.9, 0.65);
    return h < 0.5 ? mix(a, b, h * 2.0) : (h < 0.8 ? mix(b, c, (h - 0.5) / 0.3) : mix(c, d, (h - 0.8) / 0.2));
  }

  void main() {
    float m = uMotion;
    vec2 world = position.xy;
    float alpha = 1.0;
    vec3 col = vec3(0.6);
    float size = 2.5;

    if (aKind < 0.5) {
      float h = clamp(aHeat * mix(0.45, 1.0, uLoad) + 0.12 * uLoad * sin(uTime * 2.0 + aRand * 12.0) * m, 0.0, 1.0);
      col = heatColor(h);
      size = 2.7;
      world += 0.6 * vec2(sin(uTime * 1.3 + aRand * 40.0), cos(uTime * 1.1 + aRand * 31.0)) * m;
    } else if (aKind < 1.5) {
      col = vec3(0.75);
      size = 2.3;
    } else if (aKind < 2.5) {
      col = vec3(0.55);
      size = 2.2;
    } else if (aKind < 3.5) {
      float on = step(aLevel, uFill);
      col = heatColor(0.45 + 0.5 * aLevel);
      alpha = on;
      size = 3.4;
    } else if (aKind < 4.5) {
      // sparks: rise from the top of the tube while overloaded
      float ph = fract(uTime * (0.35 + 0.5 * aRand) + aRand * 7.0);
      vec2 dir = vec2((hash(aRand * 9.1) - 0.5) * 1.6, 0.6 + hash(aRand * 3.7));
      world = uTop + dir * ph * uScale * 0.42 + vec2(0.0, -ph * ph * uScale * 0.1);
      world.x += sin(uTime * 6.0 + aRand * 30.0) * 3.0 * ph;
      col = heatColor(1.0 - ph * 0.7);
      alpha = smoothstep(0.85, 0.95, uFill) * (1.0 - ph) * m;
      size = 3.8 * (1.0 - 0.5 * ph);
    } else {
      float on = step(aLevel, aHeat);
      col = heatColor(0.3 + 0.7 * aHeat);
      alpha = on;
      size = 3.0;
    }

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
    if (aKind > 3.5 && aKind < 4.5) alpha *= 1.0 - k;

    vec2 dm = world - uMouse;
    float md = length(dm);
    float near = smoothstep(mix(60.0, 110.0, k), 0.0, md);
    world += (dm / (md + 0.001)) * near * mix(4.0, 22.0, k) * m;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 0.0, 1.0);
    vColor = col * (1.0 + 0.6 * near);
    // spread out, everything becomes a faint background; empty mercury/attention slots stay hidden
    float hidden = (aKind > 2.5 && aKind < 3.5) || aKind > 4.5 ? alpha : 1.0;
    vAlpha = mix(alpha, hidden * ((0.3 + 0.2 * r3) * uDensity + 0.5 * near), k) * min(1.0, uIntro * 2.5);
    gl_PointSize = size * mix(1.0, 0.7 + 0.6 * r3, k) * (1.0 + 0.4 * near) * uPixelRatio;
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
  stateButtons: NodeListOf<HTMLButtonElement>;
  stateText: HTMLElement;
  readout: HTMLElement; // shows hovered channel
}

const N_TUBE = 90, N_MERC = 160, N_SPARK = 160, N_ATT_ROWS = 30;

export function initBurnout(els: Els) {
  const { canvas, stage } = els;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);

  // ---------- head fill (unit disc, hex-jittered) with interpolated heat ----------
  const head: [number, number, number][] = [];
  const step = 0.027;
  let row = 0;
  for (let y = -0.98; y <= 0.98; y += step * 0.866, row++) {
    for (let x = -0.98 + (row % 2) * step * 0.5; x <= 0.98; x += step) {
      const jx = x + (Math.sin(x * 91.3 + y * 17.1) * 0.5) * step * 0.35;
      const jy = y + (Math.cos(x * 23.7 - y * 61.9) * 0.5) * step * 0.35;
      if (jx * jx + jy * jy > 0.93 * 0.93) continue;
      // inverse-distance weighting of the channel values
      let ws = 0, vs = 0;
      for (const c of channels) {
        const d2 = (jx - c.x) ** 2 + (jy - c.y) ** 2 + 0.02;
        const w = 1 / (d2 * d2);
        ws += w; vs += w * c.beta;
      }
      const beta = vs / ws;
      head.push([jx, jy, Math.min(1, Math.max(0, (beta - 0.28) / 0.24))]);
    }
  }
  const outline: [number, number][] = [];
  for (let a = 0; a < Math.PI * 2; a += 0.028) outline.push([Math.cos(a), Math.sin(a)]);
  for (let t = 0; t <= 1; t += 0.12) { outline.push([-0.11 + 0.11 * t, 0.995 + 0.14 * t]); outline.push([0.11 - 0.11 * t, 0.995 + 0.14 * t]); }
  for (const s of [-1, 1]) for (let a = -1.2; a <= 1.2; a += 0.17) outline.push([s * (1.0 + 0.06 * Math.cos(a)), 0.18 * Math.sin(a)]);

  const nHead = head.length, nOut = outline.length, nAtt = attention.length * N_ATT_ROWS;
  const total = nHead + nOut + N_TUBE + N_MERC + N_SPARK + nAtt;
  const pos = new Float32Array(total * 3);
  const aKind = new Float32Array(total);
  const aHeat = new Float32Array(total);
  const aRand = new Float32Array(total);
  const aLevel = new Float32Array(total);
  for (let i = 0; i < total; i++) { const r = (Math.sin(i * 12.9898 + 5.1) * 43758.5453) % 1; aRand[i] = r < 0 ? r + 1 : r; }
  let o = 0;
  const kHead = o; head.forEach((h, i) => { aKind[o + i] = 0; aHeat[o + i] = h[2]; }); o += nHead;
  const kOut = o; for (let i = 0; i < nOut; i++) aKind[o + i] = 1; o += nOut;
  const kTube = o; for (let i = 0; i < N_TUBE; i++) aKind[o + i] = 2; o += N_TUBE;
  const kMerc = o; for (let i = 0; i < N_MERC; i++) { aKind[o + i] = 3; aLevel[o + i] = i / (N_MERC - 1); } o += N_MERC;
  const kSpark = o; for (let i = 0; i < N_SPARK; i++) aKind[o + i] = 4; o += N_SPARK;
  const kAtt = o;
  attention.forEach((v, b) => {
    for (let r = 0; r < N_ATT_ROWS; r++) { const i = o + b * N_ATT_ROWS + r; aKind[i] = 5; aHeat[i] = v; aLevel[i] = (r + 0.5) / N_ATT_ROWS; }
  });

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pos, 3);
  geo.setAttribute("position", posAttr);
  geo.setAttribute("aKind", new THREE.BufferAttribute(aKind, 1));
  geo.setAttribute("aHeat", new THREE.BufferAttribute(aHeat, 1));
  geo.setAttribute("aRand", new THREE.BufferAttribute(aRand, 1));
  geo.setAttribute("aLevel", new THREE.BufferAttribute(aLevel, 1));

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
    uLoad: { value: 1 },
    uFill: { value: 1 },
    uTop: { value: new THREE.Vector2() },
    uScale: { value: 300 },
  };
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms, transparent: true, depthTest: false }),
  );
  points.frustumCulled = false;
  scene.add(points);

  // ---------- layout ----------
  let W = 0, H = 0, stageBottom = 1;
  const g = { hx: 0, hy: 0, R: 1, tx: 0, tTop: 0, tBot: 0, ax0: 0, ax1: 0, ay: 0, ah: 0 };
  function layout() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    uniforms.uPixelRatio.value = dpr;
    camera.left = -W / 2; camera.right = W / 2; camera.top = H / 2; camera.bottom = -H / 2;
    camera.updateProjectionMatrix();
    const r = stage.getBoundingClientRect();
    const sx = r.left, sy = r.top + scrollY, sw = r.width, sh = r.height;
    stageBottom = sy + sh;
    g.R = Math.min(sw * 0.3, sh * 0.29);
    g.hx = sx + sw * 0.42; g.hy = sy + sh * 0.37;
    g.tx = g.hx + g.R * 1.5; g.tTop = g.hy - g.R * 0.62; g.tBot = g.hy + g.R * 0.78;
    g.ax0 = sx + sw * 0.07; g.ax1 = sx + sw * 0.93; g.ay = sy + sh * 0.97; g.ah = sh * 0.17;
    uniforms.uScale.value = g.R;
    uniforms.uViewport.value.set(W, H);
    uniforms.uSpreadStart.value = stageBottom;
    uniforms.uDensity.value = Math.min(1, Math.max(0.45, Math.sqrt((W * H) / (1280 * 800))));
    const toW = (x: number, y: number, i: number) => { pos[i * 3] = x - W / 2; pos[i * 3 + 1] = H / 2 - y; };
    head.forEach(([x, y], i) => toW(g.hx + x * g.R, g.hy - y * g.R, kHead + i));
    outline.forEach(([x, y], i) => toW(g.hx + x * g.R, g.hy - y * g.R, kOut + i));
    // thermometer: tube outline (two walls + bulb) and mercury column
    const tw = Math.max(7, g.R * 0.07), bulb = tw * 2.1;
    const wall = Math.floor((N_TUBE - 30) / 2);
    for (let i = 0; i < wall; i++) {
      const y = g.tTop + (i / (wall - 1)) * (g.tBot - g.tTop);
      toW(g.tx - tw, y, kTube + i);
      toW(g.tx + tw, y, kTube + wall + i);
    }
    for (let i = 0; i < 30; i++) {
      const a = -Math.PI / 2 + 0.55 + (i / 29) * (Math.PI * 2 - 1.1);
      toW(g.tx + Math.cos(a) * bulb, g.tBot + bulb * 0.9 + Math.sin(a) * bulb, kTube + 2 * wall + i);
    }
    // mercury: two interleaved columns, plus a few dots filling the bulb
    for (let i = 0; i < N_MERC; i++) {
      const f = i / (N_MERC - 1);
      const y = g.tBot + bulb * 0.9 - f * (g.tBot + bulb * 0.9 - g.tTop);
      const col = i % 2 ? -0.38 : 0.38;
      const widen = f < 0.12 ? 1.9 : 1; // wider inside the bulb
      toW(g.tx + col * tw * widen, y, kMerc + i);
    }
    uniforms.uTop.value.set(g.tx - W / 2, H / 2 - g.tTop);
    // attention columns
    attention.forEach((_, b) => {
      const x = g.ax0 + ((b + 0.5) / attention.length) * (g.ax1 - g.ax0);
      for (let rr = 0; rr < N_ATT_ROWS; rr++) toW(x, g.ay - ((rr + 0.5) / N_ATT_ROWS) * g.ah, kAtt + b * N_ATT_ROWS + rr);
    });
    posAttr.needsUpdate = true;

    // HTML overlays inside the stage (they scroll with it)
    const local = (x: number, y: number) => ({ x: x - sx, y: y - sy });
    stage.querySelectorAll<HTMLElement>("[data-ch]").forEach((el) => {
      const c = channels.find((q) => q.name === el.dataset.ch)!;
      const p = local(g.hx + c.x * g.R, g.hy - c.y * g.R);
      el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    });
    const th = stage.querySelector<HTMLElement>(".thermo-label");
    if (th) { const p = local(g.tx, g.tBot + bulb * 2.2); th.style.transform = `translate(${p.x}px, ${p.y}px)`; }
    stage.querySelectorAll<HTMLElement>("[data-hz]").forEach((el) => {
      const hz = Number(el.dataset.hz);
      const p = local(g.ax0 + ((hz + 0.5) / attention.length) * (g.ax1 - g.ax0), g.ay + 8);
      el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    });
    const beta = stage.querySelector<HTMLElement>(".beta-band");
    if (beta) {
      const a = local(g.ax0 + (13 / attention.length) * (g.ax1 - g.ax0), g.ay - g.ah - 4);
      const b = local(g.ax0 + (31 / attention.length) * (g.ax1 - g.ax0), g.ay);
      beta.style.cssText = `left:${a.x}px;top:${a.y}px;width:${b.x - a.x}px;height:${b.y - a.y}px`;
    }
    const lowBand = stage.querySelector<HTMLElement>(".low-band");
    if (lowBand) {
      const a = local(g.ax0, g.ay - g.ah - 4);
      const b = local(g.ax0 + (8 / attention.length) * (g.ax1 - g.ax0), g.ay);
      lowBand.style.cssText = `left:${a.x}px;top:${a.y}px;width:${b.x - a.x}px;height:${b.y - a.y}px`;
    }
    onScroll();
  }

  // ---------- state ----------
  const texts: Record<string, string> = {
    rest: "Rest recording: the gauge stays low and the head stays dark.",
    load: "During the multitasking test: the gauge overflows and the head heats up.",
  };
  let state = "load";
  function setState(s: string, animate = true) {
    state = s;
    els.stateButtons.forEach((b) => b.classList.toggle("is-on", b.dataset.state === s));
    els.stateText.textContent = texts[s];
    const d = animate && !reduced ? 1.4 : 0;
    gsap.to(uniforms.uLoad, { value: s === "load" ? 1 : 0, duration: d, ease: "power2.inOut" });
    gsap.to(uniforms.uFill, { value: s === "load" ? 1 : 0.22, duration: d * 1.2, ease: s === "load" ? "power3.in" : "power2.out" });
  }
  let auto = !reduced, timer = 0;
  const loop = () => { if (!auto) return; timer = window.setTimeout(() => { if (!auto) return; setState(state === "load" ? "rest" : "load"); loop(); }, 5200); };
  els.stateButtons.forEach((b) => b.addEventListener("click", () => { auto = false; clearTimeout(timer); setState(b.dataset.state!); }));

  // channel hover
  const idle = els.readout.textContent;
  stage.querySelectorAll<HTMLElement>("[data-ch]").forEach((el) => {
    const c = channels.find((q) => q.name === el.dataset.ch)!;
    const on = () => { els.readout.innerHTML = `<b>${c.name}</b> · ${c.area} · beta power ≈ ${c.beta.toFixed(2)}`; el.classList.add("is-on"); };
    const off = () => { els.readout.textContent = idle; el.classList.remove("is-on"); };
    el.addEventListener("pointerenter", on); el.addEventListener("pointerleave", off);
    el.addEventListener("focus", on); el.addEventListener("blur", off);
  });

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
  setState("load", false);
  uniforms.uFill.value = 0.22; uniforms.uLoad.value = 0;
  if (!reduced) gsap.delayedCall(0.8, () => setState("load"));
  else setState("load", false);
  loop();

  // ---------- loop ----------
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
    (stage.parentElement ?? stage).style.setProperty("--labels", String(Math.max(0, 1 - spread * 4)));
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
