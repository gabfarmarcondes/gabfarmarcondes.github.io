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

  const N = 14;
  const trail: { x: number; y: number }[] = [];
  let mx = -100, my = -100, hx = -100, hy = -100;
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
    if (hx < 0) { hx = mx; hy = my; }
    const el = e.target as Element | null;
    growTarget = el?.closest("a, button, [data-cursor='grow']") || document.body.dataset.cursor === "grow" ? 1 : 0;
  });
  document.addEventListener("pointerleave", () => { mx = my = hx = hy = -100; trail.length = 0; });

  const frame = () => {
    hx += (mx - hx) * 0.45;
    hy += (my - hy) * 0.45;
    grow += (growTarget - grow) * 0.2;
    trail.unshift({ x: hx, y: hy });
    if (trail.length > N) trail.pop();

    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.lineCap = "round";
    ctx.shadowColor = "rgba(255,255,255,0.8)";
    ctx.shadowBlur = 8;
    for (let i = 1; i < trail.length; i++) {
      const a = 1 - i / trail.length;
      ctx.strokeStyle = `rgba(255,255,255,${a * 0.55})`;
      ctx.lineWidth = 3 * a + 0.3;
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(trail[i].x, trail[i].y);
      ctx.stroke();
    }
    ctx.shadowBlur = 14;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(mx, my, 3 + grow * 5, 0, Math.PI * 2);
    if (grow > 0.05) {
      ctx.fillStyle = `rgba(255,255,255,${1 - grow * 0.75})`;
    }
    ctx.fill();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
