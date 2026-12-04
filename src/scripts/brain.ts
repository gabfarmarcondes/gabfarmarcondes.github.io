// Dotted brain (top view) for the thesis page. Same dot language as the body
// on the home page: Three.js points, cursor lens, and the dots spread over
// the page on scroll and gather back on the way up.
//
// The EEG electrodes (Fpz, Cz, C3, M2) are drawn as an SVG overlay. Hovering
// an electrode or a channel lights the brain region around its electrodes and
// shows which dataset recorded it.

import * as THREE from "three";
import gsap from "gsap";
import brain from "../data/brain.json";
import { channels, electrodeInfo, type ElectrodeName } from "../data/tcc";
import { eeg } from "./signals";

const ELECTRODES = Object.keys(brain.electrodes) as ElectrodeName[];
const PINK = "#ff8fb4";

const vertex = /* glsl */ `
  attribute float aKind;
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
  uniform float uDotScale; // smaller dots when the brain is drawn small
  uniform vec2 uElec[4];
  uniform float uElecHi[4];
  uniform vec3 uElecColor[4];
  uniform vec3 uPink;
  varying vec3 vColor;
  varying float vAlpha;

  float hash(float n) { return fract(sin(n) * 43758.5453); }

  void main() {
    float m = uMotion;
    vec2 p = position.xy;
    float shade = position.z;

    // region glow around each electrode (only brain dots)
    float glow = 0.0;
    vec3 glowCol = vec3(0.0);
    float idle = 0.0;
    if (aKind < 0.5) {
      for (int i = 0; i < 4; i++) {
        float d = distance(p, uElec[i]);
        float w = smoothstep(0.3, 0.0, d);
        idle = max(idle, w);
        float g = w * uElecHi[i];
        glow = max(glow, g);
        glowCol += uElecColor[i] * g;
      }
      if (glow > 0.0) glowCol /= max(1e-3, glow * 1.0);
    }

    // slow EEG-like shimmer travelling over the cortex
    float wave = 0.5 + 0.5 * sin(uTime * 2.2 - length(p) * 9.0 + aRand * 2.0);

    p += 0.0018 * vec2(sin(uTime * 1.3 + aRand * 40.0), cos(uTime * 1.1 + aRand * 31.0)) * m;
    // regions under a hovered electrode "breathe"
    p *= 1.0 + 0.006 * glow * sin(uTime * 6.0 + aRand * 6.0) * m;

    vec2 world = p * uScale + uOffset;
    world.y += uScrollPx;

    // spread position across the viewport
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

    vec3 col;
    if (aKind < 0.5) {
      col = uPink * (0.42 + 0.58 * shade) * (0.9 + 0.18 * wave * m);
      col *= 1.0 + 0.18 * idle;                       // recorded regions stay a touch brighter
      col = mix(col, glowCol * 1.15 + 0.12, glow * 0.85);
    } else if (aKind < 1.5) {
      col = mix(uPink, vec3(1.0), 0.55);              // brain contour
    } else {
      col = vec3(0.5);                                // scalp, nose, ears
    }
    col *= 1.0 + 0.7 * near;
    vColor = col;

    vAlpha = mix(1.0, (0.3 + 0.2 * r3) * uDensity + 0.5 * near, k) * min(1.0, uIntro * 2.5);
    float s = (aKind > 0.5 ? 2.6 : 2.4) * (1.0 + 0.5 * glow) * (1.0 + 0.4 * near);
    s *= mix(1.0, 0.7 + 0.6 * r3, k);
    gl_PointSize = s * mix(uDotScale, 1.0, k) * uPixelRatio;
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
  overlay: SVGSVGElement;
  tooltip: HTMLElement;
  triggers: NodeListOf<HTMLElement>; // channel buttons, [data-channel]
}

export function initBrain(els: Els) {
  const { canvas, stage, overlay, tooltip } = els;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);

  const pts = brain.points as number[][];
  const n = pts.length;
  const pos = new Float32Array(n * 3);
  const aKind = new Float32Array(n);
  const aRand = new Float32Array(n);
  pts.forEach(([x, y, k, sh], i) => {
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = sh;
    aKind[i] = k;
    const r = (Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;
    aRand[i] = r < 0 ? r + 1 : r;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aKind", new THREE.BufferAttribute(aKind, 1));
  geo.setAttribute("aRand", new THREE.BufferAttribute(aRand, 1));

  const elecPos = ELECTRODES.map((e) => new THREE.Vector2(...(brain.electrodes[e] as [number, number])));
  const channelOf = (e: ElectrodeName) => channels.find((c) => c.id === electrodeInfo[e].channel)!;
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
    uDotScale: { value: 1 },
    uElec: { value: elecPos },
    uElecHi: { value: [0, 0, 0, 0] },
    uElecColor: { value: ELECTRODES.map((e) => new THREE.Color(channelOf(e).color)) },
    uPink: { value: new THREE.Color(PINK) },
  };
  const points = new THREE.Points(
    geo,
    new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms, transparent: true, depthTest: false }),
  );
  points.frustumCulled = false;
  scene.add(points);

  // ---------- layout ----------
  // The canvas is fixed to the viewport. The brain is centred on the .stage
  // element as it sits at scroll 0, and follows the page via uScrollPx.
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
    scale = Math.min(r.width / 2.5, r.height / 2.3);
    uniforms.uDotScale.value = Math.min(1, Math.max(0.6, scale / 300));
    stageBottom = top + r.height;
    uniforms.uScale.value = scale;
    uniforms.uOffset.value.set(cx - W / 2, H / 2 - cy);
    uniforms.uViewport.value.set(W, H);
    uniforms.uSpreadStart.value = stageBottom;
    uniforms.uDensity.value = Math.min(1, Math.max(0.45, Math.sqrt((W * H) / (1280 * 800))));
    onScroll();
  }

  const toScreen = (bx: number, by: number) => ({ x: cx + bx * scale, y: cy - by * scale - scrollY });

  // ---------- overlay: electrodes and channel lines ----------
  const NS = "http://www.w3.org/2000/svg";
  const lines = new Map<string, SVGLineElement>();
  for (const c of channels) {
    const l = document.createElementNS(NS, "line");
    l.classList.add("deriv");
    l.dataset.line = c.id;
    l.style.setProperty("--c", c.color);
    overlay.appendChild(l);
    lines.set(c.id, l);
  }
  const nodes = new Map<ElectrodeName, SVGGElement>();
  for (const e of ELECTRODES) {
    const g = document.createElementNS(NS, "g");
    g.classList.add("elec");
    g.dataset.electrode = e;
    g.setAttribute("tabindex", "0");
    g.setAttribute("role", "button");
    g.setAttribute("aria-label", `${e}: ${electrodeInfo[e].place}`);
    g.style.setProperty("--c", channelOf(e).color);
    g.innerHTML = `<circle class="hit" r="22"></circle><circle class="pulse" r="9"></circle><circle class="ring" r="9"></circle><circle class="core" r="3"></circle><text x="15" y="4">${e === "M2" ? "M2 / A2" : e}</text>`;
    overlay.appendChild(g);
    nodes.set(e, g);
  }

  // ---------- hover state ----------
  const hiTarget = [0, 0, 0, 0];
  let active: { channel: string; electrode?: ElectrodeName } | null = null;
  const tCanvas = tooltip.querySelector("canvas")!;
  const tctx = tCanvas.getContext("2d")!;

  function setActive(channelId: string | null, electrode?: ElectrodeName) {
    active = channelId ? { channel: channelId, electrode } : null;
    hiTarget.fill(0);
    overlay.querySelectorAll(".is-on").forEach((el) => el.classList.remove("is-on"));
    els.triggers.forEach((t) => t.classList.toggle("is-on", !!channelId && t.dataset.channel === channelId));
    document.body.dataset.cursor = channelId ? "grow" : "";
    // the details take the place of the intro paragraph (CSS), or open as a
    // bottom sheet on narrow screens; they never cover the brain
    tooltip.parentElement?.classList.toggle("is-detail", !!channelId);
    if (!channelId) { tooltip.classList.remove("is-open"); return; }
    const c = channels.find((x) => x.id === channelId)!;
    c.electrodes.forEach((e) => {
      hiTarget[ELECTRODES.indexOf(e)] = 1;
      nodes.get(e)!.classList.add("is-on");
    });
    lines.get(channelId)!.classList.add("is-on");
    const head = electrode
      ? `<p class="tt-elec mono">${electrode === "M2" ? "M2 / A2" : electrode}</p><p class="tt-place">${electrodeInfo[electrode].place}</p>`
      : "";
    tooltip.style.setProperty("--c", c.color);
    tooltip.innerHTML = `${head}
      <p class="tt-channel"><span class="mono">Channel</span>${c.name}</p>
      <ul class="tt-datasets">${c.datasets.map((d) => `<li><b>${d.name}</b><span class="mono">${d.detail}</span></li>`).join("")}</ul>
      <p class="tt-text">${c.text}</p>`;
    tooltip.appendChild(tCanvas);
    tooltip.classList.add("is-open");
  }

  overlay.addEventListener("pointerover", (e) => {
    const g = (e.target as Element).closest<SVGGElement>(".elec");
    if (g) { const el = g.dataset.electrode as ElectrodeName; setActive(electrodeInfo[el].channel, el); }
  });
  overlay.addEventListener("pointerout", (e) => {
    const to = e.relatedTarget as Element | null;
    if (!to || !to.closest(".elec")) setActive(null);
  });
  nodes.forEach((g, el) => {
    g.addEventListener("focus", () => setActive(electrodeInfo[el].channel, el));
    g.addEventListener("blur", () => setActive(null));
    g.addEventListener("click", () => setActive(electrodeInfo[el].channel, el)); // touch
  });
  els.triggers.forEach((t) => {
    const id = t.dataset.channel!;
    t.addEventListener("pointerenter", () => setActive(id));
    t.addEventListener("pointerleave", () => setActive(null));
    t.addEventListener("focus", () => setActive(id));
    t.addEventListener("blur", () => setActive(null));
  });

  // ---------- input / scroll ----------
  let mx = -1, my = -1;
  addEventListener("pointermove", (e) => { mx = e.clientX; my = e.clientY; });
  document.documentElement.addEventListener("mouseleave", () => { mx = my = -1; });

  let scrollSpread = 0;
  function onScroll() {
    // start coming apart when half of the stage has scrolled past
    const start = stageBottom * 0.35;
    scrollSpread = reduced ? 0 : Math.min(1, Math.max(0, (scrollY - start) / (stageBottom * 0.6)));
    if (scrollSpread > 0.05 && active) setActive(null);
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", layout);
  layout();
  // fonts / images can move the stage after first paint
  addEventListener("load", layout);

  // ---------- loop ----------
  const intro = { spread: reduced ? 0 : 1 };
  if (!reduced) {
    gsap.to(intro, { spread: 0, duration: 2.4, ease: "power3.inOut", delay: 0.15 });
    gsap.to(uniforms.uIntro, { value: 1, duration: 1.2, ease: "power2.out" });
  }
  let spread = intro.spread;
  const start = performance.now();

  function drawTrace(t: number, color: string) {
    const w = tCanvas.clientWidth, h = tCanvas.clientHeight;
    const dpr = uniforms.uPixelRatio.value;
    if (tCanvas.width !== Math.round(w * dpr)) { tCanvas.width = Math.round(w * dpr); tCanvas.height = Math.round(h * dpr); }
    tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tctx.clearRect(0, 0, w, h);
    tctx.beginPath();
    for (let i = 0; i <= w; i++) {
      const v = eeg(t - 2 + (i / w) * 2);
      const y = h / 2 - v * h * 0.42;
      i ? tctx.lineTo(i, y) : tctx.moveTo(i, y);
    }
    tctx.strokeStyle = color;
    tctx.lineWidth = 1.3;
    tctx.shadowColor = color;
    tctx.shadowBlur = 6;
    tctx.stroke();
  }

  function tick(now: number) {
    const t = (now - start) / 1000;
    uniforms.uTime.value = t;
    const target = Math.max(scrollSpread, intro.spread);
    spread += (target - spread) * (intro.spread > 0.001 ? 1 : 0.14);
    uniforms.uSpread.value = spread;
    uniforms.uScrollPx.value = reduced ? 0 : scrollY;
    for (let i = 0; i < 4; i++) uniforms.uElecHi.value[i] += (hiTarget[i] - uniforms.uElecHi.value[i]) * 0.12;
    if (mx >= 0) uniforms.uMouse.value.set(mx - W / 2, H / 2 - my);
    else uniforms.uMouse.value.set(1e5, 1e5);

    // overlay follows the brain; fades as soon as the dots start to leave
    const vis = Math.max(0, 1 - spread * 5);
    overlay.style.opacity = String(vis);
    overlay.style.visibility = vis > 0.01 ? "visible" : "hidden";
    const sp = new Map<ElectrodeName, { x: number; y: number }>();
    ELECTRODES.forEach((e) => {
      const [bx, by] = brain.electrodes[e] as [number, number];
      const s = toScreen(bx, by);
      sp.set(e, s);
      const g = nodes.get(e)!;
      g.setAttribute("transform", `translate(${s.x} ${s.y})`);
      // keep labels on screen: flip to the left near the right edge
      const label = g.querySelector("text")!;
      const flip = s.x > W - 90;
      label.setAttribute("x", flip ? "-15" : "15");
      label.setAttribute("text-anchor", flip ? "end" : "start");
    });
    for (const c of channels) {
      const a = sp.get(c.electrodes[0])!, b = sp.get(c.electrodes[1])!;
      const l = lines.get(c.id)!;
      l.setAttribute("x1", String(a.x)); l.setAttribute("y1", String(a.y));
      l.setAttribute("x2", String(b.x)); l.setAttribute("y2", String(b.y));
    }

    if (active) {
      const c = channels.find((x) => x.id === active!.channel)!;
      drawTrace(t, c.color);
    }

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// Static fallback without WebGL: draw the brain once on a 2D canvas.
export function drawStaticBrain(canvas: HTMLCanvasElement, stage: HTMLElement) {
  const c2 = canvas.cloneNode() as HTMLCanvasElement;
  canvas.replaceWith(c2);
  const ctx = c2.getContext("2d");
  if (!ctx) return;
  const draw = () => {
    const r = stage.getBoundingClientRect();
    const W = r.width, H = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c2.style.cssText = `position:absolute;left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${W}px;height:${H}px`;
    c2.width = W * dpr; c2.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = Math.min(W / 2.35, H / 2.3);
    for (const [x, y, k, sh] of brain.points as number[][]) {
      const v = k === 0 ? 0.42 + 0.58 * sh : 1;
      ctx.fillStyle = k === 2 ? "#808080" : k === 1 ? "#ffc7da" : `rgba(255,143,180,${v})`;
      ctx.beginPath();
      ctx.arc(W / 2 + x * s, H / 2 - y * s, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  draw();
  addEventListener("resize", draw);
}
