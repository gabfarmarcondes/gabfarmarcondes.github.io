// Small white dot with a short glowing trail. Only on fine pointers (mouse)
// and when the user has not asked for reduced motion.

export function initCursor() {
  const fine = matchMedia("(pointer: fine)").matches;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!fine || reduced) return;

  document.documentElement.classList.add("custom-cursor");
  const canvas = document.createElement("canvas");
  canvas.className = "cursor-layer";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d")!;

  const N = 18;
  const trail: { x: number; y: number }[] = [];
  let mx = -100, my = -100, hx = -100, hy = -100;
  let visible = false;
  let grow = 0, growTarget = 0;
  let dpr = 1;

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener("resize", resize);

  addEventListener("pointermove", (e) => {
    mx = e.clientX; my = e.clientY;
    if (!visible) {
      // coming back into the window: start fresh, no streak from the old spot
      visible = true;
      hx = mx; hy = my;
      trail.length = 0;
    }
    const el = e.target as Element | null;
    growTarget = el?.closest("a, button, [data-cursor='grow']") || document.body.dataset.cursor === "grow" ? 1 : 0;
  });
  // the pointer left the window (taskbar, other monitor, other app):
  // hide the cursor and its trail instead of letting it fly to a corner
  const hide = () => { visible = false; trail.length = 0; };
  document.documentElement.addEventListener("mouseleave", hide);
  addEventListener("mouseout", (e) => { if (!e.relatedTarget) hide(); });
  addEventListener("blur", hide);
  document.addEventListener("visibilitychange", () => { if (document.hidden) hide(); });

  let last = performance.now();
  let vx = 0, vy = 0;

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!visible) {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      requestAnimationFrame(frame);
      return;
    }
    // frame-rate independent easing: the dot glides after the mouse
    const follow = 1 - Math.pow(1 - 0.3, dt * 60);
    const px = hx, py = hy;
    hx += (mx - hx) * follow;
    hy += (my - hy) * follow;
    // smoothed velocity (px/frame) for the stretch
    vx += ((hx - px) - vx) * 0.35;
    vy += ((hy - py) - vy) * 0.35;
    grow += (growTarget - grow) * (1 - Math.pow(1 - 0.18, dt * 60));
    trail.unshift({ x: hx, y: hy });
    if (trail.length > N) trail.pop();

    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(255,255,255,0.8)";
    ctx.shadowBlur = 10;
    // trail: one tapered ribbon (no overlapping segments), fading to the tail
    const n = trail.length;
    if (n > 2) {
      const left: { x: number; y: number }[] = [];
      const right: { x: number; y: number }[] = [];
      for (let i = 0; i < n; i++) {
        const a = trail[Math.max(0, i - 1)], b = trail[Math.min(n - 1, i + 1)];
        let dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        dx /= len; dy /= len;
        const w = 4.2 * (1 - i / (n - 1)) + 0.15;
        left.push({ x: trail[i].x - dy * w, y: trail[i].y + dx * w });
        right.push({ x: trail[i].x + dy * w, y: trail[i].y - dx * w });
      }
      const g = ctx.createLinearGradient(trail[0].x, trail[0].y, trail[n - 1].x, trail[n - 1].y);
      g.addColorStop(0, "rgba(255,255,255,0.65)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(left[0].x, left[0].y);
      for (let i = 1; i < n; i++) ctx.lineTo(left[i].x, left[i].y);
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
      ctx.closePath();
      ctx.fill();
    }

    // dot: slightly stretched along the direction of motion
    const speed = Math.hypot(vx, vy);
    const stretch = Math.min(1.45, 1 + speed * 0.025);
    const r = 4.5 + grow * 7;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(Math.atan2(vy, vx));
    ctx.scale(stretch, 1 / Math.sqrt(stretch));
    ctx.shadowBlur = 16;
    ctx.fillStyle = `rgba(255,255,255,${1 - grow * 0.8})`;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    if (grow > 0.05) {
      // over links: the dot opens into a ring
      ctx.shadowBlur = 8;
      ctx.strokeStyle = `rgba(255,255,255,${grow * 0.9})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
