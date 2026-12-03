// Dotted human body (Three.js points) with organ hover, focus and popup.
//
// States:  idle → hover (organ glows + live signal hint)
//               → focus (camera zooms to the organ, popup lists projects)
//               → navigate (click the organ again, or a project title)
// Esc, clicking empty space or scrolling returns to idle.

import * as THREE from "three";
import gsap from "gsap";
import body from "../data/body.json";
import { projects, organInfo, type OrganKey } from "../data/projects";
import { signalFor, HEART_PERIOD } from "./signals";

const ORGAN_KEYS: (OrganKey | null)[] = [null, "brain", "eyes", "muscles", "heart", "lungs"];
const organId = (k: OrganKey) => ORGAN_KEYS.indexOf(k);

const vertex = /* glsl */ `
  attribute float aOrgan;
  attribute float aEdge;
  attribute float aRand;
  uniform float uTime;
  uniform float uScale;
  uniform vec2 uOffset;
  uniform vec2 uMouse;
  uniform vec2 uParallax;
  uniform float uHover[6];
  uniform vec3 uColors[6];
  uniform float uFocus;
  uniform float uFocusAmt;
  uniform float uPixelRatio;
  uniform float uZoom;
  uniform float uMotion;
  uniform float uIntro;
  uniform float uSpread;   // 0 = body, 1 = spread over the whole page
  uniform vec2 uViewport;  // css px
  uniform float uScrollPx; // window.scrollY
  uniform float uHeroH;    // hero height in px
  uniform float uDensity;  // < 1 on small screens, where the same dots are packed tighter
  varying vec3 vColor;
  varying float vAlpha;

  float hash(float n) { return fract(sin(n) * 43758.5453); }

  float beat(float t) {
    float p = mod(t, ${HEART_PERIOD.toFixed(2)}) / ${HEART_PERIOD.toFixed(2)};
    return exp(-pow((p - 0.255) / 0.03, 2.0)) + 0.45 * exp(-pow((p - 0.52) / 0.06, 2.0));
  }

  void main() {
    int o = int(aOrgan + 0.5);
    vec2 p = position.xy;
    float m = uMotion;

    // organ motion
    if (o == 4) { vec2 c = vec2(0.03, 0.47); p = c + (p - c) * (1.0 + 0.16 * beat(uTime) * m); }
    if (o == 5) { vec2 c = vec2(sign(p.x) * 0.082, 0.47); p = c + (p - c) * (1.0 + 0.045 * sin(uTime * 1.57) * m); }
    // idle drift + breathing
    p += 0.0016 * vec2(sin(uTime * 1.3 + aRand * 40.0), cos(uTime * 1.1 + aRand * 31.0)) * m;
    p.y += 0.0025 * sin(uTime * 1.57) * smoothstep(-0.1, 0.7, p.y) * m;
    // fake depth parallax
    p += uParallax * position.z * 0.012 * m;

    vec2 world = p * uScale + uOffset;
    // the body follows the page while it scrolls away
    world.y += uScrollPx;

    // spread position: each point has its own spot across the viewport,
    // drifts slowly, and moves with a little parallax as the page scrolls
    float r2 = hash(aRand * 78.233 + 1.0);
    float r3 = hash(aRand * 12.989 + 7.0);
    float extra = max(0.0, uScrollPx - uHeroH);
    float spanY = uViewport.y * 1.15;
    vec2 target;
    target.x = (aRand - 0.5) * uViewport.x * 1.08;
    target.y = mod(r2 * spanY + extra * 0.18 * (0.3 + 0.7 * r3), spanY) - spanY * 0.5;
    target += 9.0 * vec2(sin(uTime * 0.31 + aRand * 50.0), cos(uTime * 0.27 + r2 * 40.0)) * m;
    target = target / uZoom + cameraPosition.xy;

    // staggered: some points leave (or come back) before others
    // (own random number, so the order is not tied to the left/right target)
    float k = clamp(uSpread * 1.4 - hash(aRand * 31.7 + 3.0) * 0.4, 0.0, 1.0);
    k = k * k * (3.0 - 2.0 * k);
    world = mix(world, target, k);

    // cursor lens: points near the mouse push away and brighten
    vec2 dm = world - uMouse;
    float md = length(dm);
    float near = smoothstep(mix(70.0, 110.0, k) / uZoom, 0.0, md);
    world += (dm / (md + 0.001)) * near * (mix(5.0, 22.0, k) / uZoom) * m;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(world, 0.0, 1.0);

    // colour
    float h = uHover[o];
    vec3 base = vec3(mix(0.36, 0.62, position.z));
    if (aEdge > 0.5) base = vec3(0.86);
    vec3 col = base;
    if (o > 0) {
      col = mix(base, uColors[o], 0.72 + 0.28 * h);
      if (o == 1) col *= 0.8 + 0.4 * (0.5 + 0.5 * sin(uTime * (2.0 + aRand * 6.0) + aRand * 30.0)) * m + (1.0 - m) * 0.2;
      if (o == 4) col *= 0.85 + 0.6 * beat(uTime) * m;
    }
    col *= 1.0 + 0.55 * h + 0.7 * near;
    vColor = col;

    float isFocus = (o > 0 && abs(float(o) - uFocus) < 0.5) ? 1.0 : 0.0;
    // spread out, the dots become a faint background so text stays readable
    vAlpha = mix(1.0, mix(0.13, 1.0, isFocus), uFocusAmt)
           * mix(1.0, (0.3 + 0.2 * r3) * uDensity + 0.5 * near, k)
           * min(1.0, uIntro * 2.5);

    float s = (aEdge > 0.5 ? 2.8 : 2.5) * (o > 0 ? 1.2 : 1.0) * (1.0 + 0.45 * h) * (1.0 + 0.4 * near);
    s *= mix(1.0, 0.7 + 0.6 * r3, k);
    gl_PointSize = s * uPixelRatio * pow(uZoom, 0.55);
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

export function initHero(root: HTMLElement) {
  const canvas = root.querySelector<HTMLCanvasElement>(".hero-canvas")!;
  const hint = root.querySelector<HTMLElement>(".organ-hint")!;
  const hintLabel = hint.querySelector<HTMLElement>(".organ-hint-label")!;
  const hintCanvas = hint.querySelector<HTMLCanvasElement>("canvas")!;
  const panel = root.querySelector<HTMLElement>(".organ-panel")!;
  const leader = root.querySelector<SVGPolylineElement>(".leader polyline")!;
  const leaderDot = root.querySelector<SVGCircleElement>(".leader circle")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- three ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);

  const pts = body.points as number[][];
  const n = pts.length;
  const pos = new Float32Array(n * 3);
  const aOrgan = new Float32Array(n);
  const aEdge = new Float32Array(n);
  const aRand = new Float32Array(n);
  pts.forEach(([x, y, o, e, z], i) => {
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    aOrgan[i] = o; aEdge[i] = e;
    aRand[i] = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    if (aRand[i] < 0) aRand[i] += 1;
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aOrgan", new THREE.BufferAttribute(aOrgan, 1));
  geo.setAttribute("aEdge", new THREE.BufferAttribute(aEdge, 1));
  geo.setAttribute("aRand", new THREE.BufferAttribute(aRand, 1));

  const colors = ORGAN_KEYS.map((k) => new THREE.Color(k ? organInfo[k].color : "#ffffff"));
  const uniforms = {
    uTime: { value: 0 },
    uScale: { value: 300 },
    uOffset: { value: new THREE.Vector2() },
    uMouse: { value: new THREE.Vector2(1e5, 1e5) },
    uParallax: { value: new THREE.Vector2() },
    uHover: { value: [0, 0, 0, 0, 0, 0] },
    uColors: { value: colors },
    uFocus: { value: -1 },
    uFocusAmt: { value: 0 },
    uSpread: { value: reduced ? 0 : 1 },
    uViewport: { value: new THREE.Vector2(1, 1) },
    uScrollPx: { value: 0 },
    uHeroH: { value: 1 },
    uDensity: { value: 1 },
    uPixelRatio: { value: 1 },
    uZoom: { value: 1 },
    uMotion: { value: reduced ? 0 : 1 },
    uIntro: { value: reduced ? 1 : 0 },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms,
    transparent: true,
    depthTest: false,
  });
  const points = new THREE.Points(geo, mat);
  // positions are scaled in the shader, so the geometry's bounding sphere
  // does not match what is drawn: never cull
  points.frustumCulled = false;
  scene.add(points);

  // organ point lists for hit testing
  const organPts = pts.filter((p) => p[2] > 0);
  const organs = body.organs as Record<string, { key: OrganKey; center: number[]; radius: number }>;

  // ---------- layout ----------
  // the canvas is fixed to the viewport (so the dots can cover the whole
  // page); the body is laid out inside the hero, which starts at the top
  let W = 0, H = 0, heroH = 0;
  const mobile = () => W < 720;
  function layout() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    heroH = root.clientHeight;
    uniforms.uViewport.value.set(W, H);
    uniforms.uHeroH.value = heroH;
    uniforms.uDensity.value = Math.min(1, Math.max(0.45, Math.sqrt((W * H) / (1280 * 800))));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    uniforms.uPixelRatio.value = dpr;
    camera.left = -W / 2; camera.right = W / 2;
    camera.top = H / 2; camera.bottom = -H / 2;
    camera.updateProjectionMatrix();
    // body occupies the area below the header
    const header = root.querySelector(".hero-header") as HTMLElement;
    const top = header.offsetTop + header.offsetHeight + 28;
    const avail = Math.min(H, heroH) - top - 28;
    const scale = Math.min(avail / 2.04, (W * 0.9) / 0.75);
    uniforms.uScale.value = scale;
    // body spans y ∈ [-1, 1.02]; place its top just under the header
    uniforms.uOffset.value.set(0, H / 2 - top - 1.02 * scale);
  }
  layout();
  addEventListener("resize", () => { layout(); if (focused) focusOn(focused, false); });

  // ---------- coordinate helpers ----------
  const toWorld = (sx: number, sy: number) => ({
    x: camera.position.x + (sx - W / 2) / camera.zoom,
    y: camera.position.y + (H / 2 - sy) / camera.zoom,
  });
  const bodyToWorld = (bx: number, by: number) => ({
    x: bx * uniforms.uScale.value + uniforms.uOffset.value.x,
    y: by * uniforms.uScale.value + uniforms.uOffset.value.y,
  });
  const worldToScreen = (wx: number, wy: number) => ({
    x: W / 2 + (wx - camera.position.x) * camera.zoom,
    y: H / 2 - (wy - camera.position.y) * camera.zoom,
  });

  function organAtScreen(sx: number, sy: number): number {
    const w = toWorld(sx, sy);
    const bx = (w.x - uniforms.uOffset.value.x) / uniforms.uScale.value;
    const by = (w.y - uniforms.uOffset.value.y) / uniforms.uScale.value;
    const tol = Math.max(0.018, 14 / (uniforms.uScale.value * camera.zoom));
    let best = 0, bestD = tol;
    for (const p of organPts) {
      const d = Math.hypot(p[0] - bx, p[1] - by);
      if (d < bestD) { bestD = d; best = p[2]; }
    }
    return best;
  }

  // ---------- state ----------
  let hovered = 0;
  let focused = 0;
  const hoverTarget = [0, 0, 0, 0, 0, 0];

  function setHover(id: number) {
    if (id === hovered) return;
    hovered = id;
    hoverTarget.fill(0);
    if (id) hoverTarget[id] = 1;
    document.body.dataset.cursor = id ? "grow" : "";
    if (id && id !== focused) {
      const key = ORGAN_KEYS[id]!;
      hintLabel.innerHTML = `<b>${organInfo[key].signal}</b> · ${organInfo[key].label}`;
      hint.style.setProperty("--accent", organInfo[key].color);
      hint.classList.add("is-on");
    } else hint.classList.remove("is-on");
  }

  function projectsFor(id: number) {
    const key = ORGAN_KEYS[id]!;
    return projects.filter((p) => p.organs.includes(key));
  }

  function renderPanel(id: number) {
    const key = ORGAN_KEYS[id]!;
    const list = projectsFor(id);
    const info = organInfo[key];
    panel.style.setProperty("--accent", info.color);
    panel.innerHTML = `
      <button class="panel-close" aria-label="Close">×</button>
      <p class="panel-kicker">${info.signal} · ${info.label}</p>
      <ul class="panel-list">
        ${list
          .map(
            (p, i) => `
          <li style="--i:${i}">
            <a href="/projects/${p.slug}/" data-slug="${p.slug}">
              <span class="panel-title">${p.title}</span>
              <span class="status ${p.status}">${p.status === "live" ? "ready" : "in progress"}</span>
            </a>
            <p class="panel-short">${p.short}</p>
          </li>`,
          )
          .join("")}
      </ul>
      <p class="panel-tip">${list.length === 1 ? `Click the ${info.label.toLowerCase()} again to open the project.` : "Choose a project."}</p>`;
    panel.querySelector(".panel-close")!.addEventListener("click", (e) => { e.stopPropagation(); unfocus(); });
  }

  function focusTarget(id: number) {
    const o = organs[id];
    const c = bodyToWorld(o.center[0], o.center[1]);
    const radiusPx = o.radius * uniforms.uScale.value;
    const zoom = Math.max(1.6, Math.min(4.2, (H * 0.2) / radiusPx));
    const sxFrac = mobile() ? 0.5 : 0.34;
    const syFrac = mobile() ? 0.3 : 0.5;
    return {
      zoom,
      x: c.x - (sxFrac * W - W / 2) / zoom,
      y: c.y + (syFrac * H - H / 2) / zoom,
    };
  }

  function focusOn(id: number, animate = true) {
    focused = id;
    uniforms.uFocus.value = id;
    renderPanel(id);
    setHover(0);
    const t = focusTarget(id);
    const d = animate && !reduced ? 1.1 : 0;
    gsap.to(camera.position, { x: t.x, y: t.y, duration: d, ease: "expo.inOut" });
    gsap.to(camera, { zoom: t.zoom, duration: d, ease: "expo.inOut" });
    gsap.to(uniforms.uFocusAmt, { value: 1, duration: d * 0.8, ease: "power2.out" });
    root.classList.add("is-focused");
    gsap.delayedCall(d * 0.6, () => focused === id && panel.classList.add("is-open"));
  }

  function unfocus() {
    if (!focused) return;
    focused = 0;
    panel.classList.remove("is-open");
    root.classList.remove("is-focused");
    const d = reduced ? 0 : 0.9;
    gsap.to(camera.position, { x: 0, y: 0, duration: d, ease: "expo.inOut" });
    gsap.to(camera, { zoom: 1, duration: d, ease: "expo.inOut" });
    gsap.to(uniforms.uFocusAmt, { value: 0, duration: d, ease: "power2.inOut" });
  }

  function openProject(id: number) {
    const list = projectsFor(id);
    if (list.length === 1) location.href = `/projects/${list[0].slug}/`;
    else {
      panel.classList.remove("nudge");
      void panel.offsetWidth;
      panel.classList.add("nudge");
    }
  }

  // ---------- input ----------
  // the canvas is fixed at the viewport origin, so client coords = canvas coords.
  // Listen on window: the spread dots react to the cursor everywhere,
  // even under the project list.
  let sx = -1, sy = -1;
  addEventListener("pointermove", (e) => {
    sx = e.clientX; sy = e.clientY;
    const overBody = e.target === canvas && uniforms.uSpread.value < 0.02;
    if (e.pointerType === "mouse") setHover(overBody ? organAtScreen(sx, sy) : 0);
  });
  document.documentElement.addEventListener("mouseleave", () => { sx = sy = -1; setHover(0); });
  canvas.addEventListener("click", (e) => {
    if (uniforms.uSpread.value > 0.02) return;
    const id = organAtScreen(e.clientX, e.clientY);
    if (!id) return unfocus();
    if (id === focused) return openProject(id);
    focusOn(id);
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape") unfocus(); });

  // keyboard access: one hidden button per organ
  root.querySelectorAll<HTMLButtonElement>("[data-organ]").forEach((btn) => {
    const id = organId(btn.dataset.organ as OrganKey);
    btn.addEventListener("focus", () => { if (!focused) setHover(id); });
    btn.addEventListener("blur", () => setHover(0));
    btn.addEventListener("click", () => (id === focused ? openProject(id) : focusOn(id)));
  });

  // scroll: the body comes apart and its dots spread over the page;
  // scrolling back up gathers them into the body again
  let scrollSpread = 0;
  const onScroll = () => {
    scrollSpread = reduced ? 0 : Math.min(1, Math.max(0, scrollY / (heroH * 0.75)));
    if (scrollSpread > 0.05) unfocus();
    canvas.style.pointerEvents = scrollSpread > 0.02 ? "none" : "";
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // ---------- hint signal ----------
  const hctx = hintCanvas.getContext("2d")!;
  function drawHint(t: number) {
    if (!hovered || hovered === focused) return;
    const key = ORGAN_KEYS[hovered]!;
    const fn = signalFor[key];
    const w = hintCanvas.clientWidth, h = hintCanvas.clientHeight;
    const dpr = uniforms.uPixelRatio.value;
    if (hintCanvas.width !== w * dpr) { hintCanvas.width = w * dpr; hintCanvas.height = h * dpr; }
    hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hctx.clearRect(0, 0, w, h);
    hctx.beginPath();
    const span = key === "lungs" ? 8 : key === "heart" ? 2.8 : 1.6;
    for (let i = 0; i <= w; i++) {
      const v = fn(t - span + (i / w) * span);
      const y = h / 2 - v * h * 0.42;
      i ? hctx.lineTo(i, y) : hctx.moveTo(i, y);
    }
    hctx.strokeStyle = organInfo[key].color;
    hctx.lineWidth = 1.4;
    hctx.shadowColor = organInfo[key].color;
    hctx.shadowBlur = 6;
    hctx.stroke();
  }

  // ---------- loop ----------
  // intro: dots start spread over the screen and gather into the body
  const intro = { spread: reduced ? 0 : 1 };
  if (!reduced) gsap.to(intro, { spread: 0, duration: 2.4, ease: "power3.inOut", delay: 0.2 });
  if (!reduced) gsap.to(uniforms.uIntro, { value: 1, duration: 1.2, ease: "power2.out" });
  const par = new THREE.Vector2();
  const start = performance.now();
  let spread = intro.spread;

  function tick(now: number) {
    const t = (now - start) / 1000;
    // ease toward the scroll target so fast scrolls still look smooth
    const target = Math.max(scrollSpread, intro.spread);
    spread += (target - spread) * (intro.spread > 0.001 ? 1 : 0.14);
    uniforms.uSpread.value = spread;
    uniforms.uScrollPx.value = reduced ? 0 : scrollY;
    uniforms.uTime.value = t;
    uniforms.uZoom.value = camera.zoom;
    camera.updateProjectionMatrix();
    for (let i = 0; i < 6; i++) uniforms.uHover.value[i] += (hoverTarget[i] - uniforms.uHover.value[i]) * 0.12;

    if (sx >= 0) {
      const w = toWorld(sx, sy);
      uniforms.uMouse.value.set(w.x, w.y);
      par.set((sx / W - 0.5) * 2, (sy / H - 0.5) * -2);
    } else {
      uniforms.uMouse.value.set(1e5, 1e5);
      par.set(0, 0);
    }
    uniforms.uParallax.value.lerp(par, 0.05);

    // hint follows the hovered organ
    if (hovered && hovered !== focused) {
      const o = organs[hovered];
      const torso = o.center[1] > -0.1 && o.center[1] < 0.66;
      const wpt = bodyToWorld(torso ? 0.3 : o.center[0] + o.radius + 0.03, o.center[1]);
      const s = worldToScreen(wpt.x, wpt.y);
      hint.style.transform = `translate(${s.x + 18}px, ${s.y - 22}px)`;
      drawHint(t);
    }

    // leader line from focused organ to the panel
    if (focused && panel.classList.contains("is-open")) {
      const o = organs[focused];
      const c = bodyToWorld(o.center[0], o.center[1]);
      const a = worldToScreen(c.x, c.y);
      const pr = panel.getBoundingClientRect();
      const rr = root.getBoundingClientRect();
      let pts: string;
      if (mobile()) {
        const bx = pr.left - rr.left + 28, by = pr.top - rr.top;
        pts = `${a.x},${a.y} ${a.x},${a.y + (by - a.y) * 0.5} ${bx},${a.y + (by - a.y) * 0.5} ${bx},${by}`;
      } else {
        const bx = pr.left - rr.left, by = pr.top - rr.top + 30;
        const ex = a.x + (bx - a.x) * 0.45;
        pts = `${a.x},${a.y} ${ex},${by} ${bx},${by}`;
      }
      leader.setAttribute("points", pts);
      leaderDot.setAttribute("cx", String(a.x));
      leaderDot.setAttribute("cy", String(a.y));
      root.classList.add("leader-on");
    } else root.classList.remove("leader-on");

    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

// Fallback when WebGL is unavailable (disabled GPU, old device): draw the
// same body once, static, on a 2D canvas. Projects stay reachable below.
export function drawStaticBody(root: HTMLElement) {
  const old = root.querySelector<HTMLCanvasElement>(".hero-canvas")!;
  const canvas = old.cloneNode() as HTMLCanvasElement; // a canvas that never had a webgl context
  old.replaceWith(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const draw = () => {
    const W = root.clientWidth, H = root.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const header = root.querySelector(".hero-header") as HTMLElement;
    const top = header.offsetTop + header.offsetHeight + 28;
    const scale = Math.min((H - top - 28) / 2.04, (W * 0.9) / 0.75);
    const offY = H / 2 - top - 1.02 * scale;
    for (const [x, y, o, e, z] of body.points as number[][]) {
      const key = ORGAN_KEYS[o];
      const g = Math.round(255 * (e ? 0.86 : 0.36 + 0.26 * z));
      ctx.fillStyle = key ? organInfo[key].color : `rgb(${g},${g},${g})`;
      ctx.beginPath();
      ctx.arc(W / 2 + x * scale, H / 2 - (y * scale + offY), o ? 1.5 : 1.25, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  draw();
  addEventListener("resize", draw);
}
