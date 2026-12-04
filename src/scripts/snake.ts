// Background snake for the Motor Imagery BCI page. It chases a glowing target
// the way the project's grid game moves: each step the snake "imagines" the
// right direction, and a simulated decoder gets it right with the accuracy of
// subject 8's held-out run (otherwise one of the other three classes comes
// out). Wrong decodes are visible, as in the real game.

const DIRS = [
  { name: "Left hand", dx: -1, dy: 0 },
  { name: "Right hand", dx: 1, dy: 0 },
  { name: "Both feet", dx: 0, dy: 1 },
  { name: "Tongue", dx: 0, dy: -1 },
];

export function initSnake(canvas: HTMLCanvasElement, hud: HTMLElement, accuracy: number) {
  const ctx = canvas.getContext("2d")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const CELL = 30;
  let cols = 0, rows = 0, w = 0, h = 0;
  let snake: { x: number; y: number }[] = [];
  let target = { x: 0, y: 0 };
  let flash = 0; // >0 right after a wrong decode
  let burst = 0; // >0 right after eating
  let hits = 0, turns = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.max(8, Math.floor(w / CELL));
    rows = Math.max(8, Math.floor(h / CELL));
    snake = snake.map((c) => ({ x: wrap(c.x, cols), y: wrap(c.y, rows) }));
    if (target.x >= cols || target.y >= rows) placeTarget();
    if (!snake.length) {
      const cx = Math.floor(cols * 0.3), cy = Math.floor(rows * 0.6);
      snake = Array.from({ length: 5 }, (_, i) => ({ x: cx - i, y: cy }));
      placeTarget();
    }
    draw(0);
  }

  function placeTarget() {
    do {
      target = { x: 2 + Math.floor(Math.random() * (cols - 4)), y: 2 + Math.floor(Math.random() * (rows - 4)) };
    } while (snake.some((s) => s.x === target.x && s.y === target.y));
  }

  const wrap = (v: number, n: number) => ((v % n) + n) % n;

  function intended(): number {
    const head = snake[0];
    // shortest way on a wrapping grid
    let dx = target.x - head.x, dy = target.y - head.y;
    if (Math.abs(dx) > cols / 2) dx -= Math.sign(dx) * cols;
    if (Math.abs(dy) > rows / 2) dy -= Math.sign(dy) * rows;
    const opts: number[] = [];
    if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) opts.push(dx < 0 ? 0 : 1);
    if (dy !== 0) opts.push(dy > 0 ? 2 : 3);
    if (Math.abs(dx) < Math.abs(dy) && dx !== 0) opts.push(dx < 0 ? 0 : 1);
    const neck = snake[1];
    for (const o of opts) {
      const nx = wrap(head.x + DIRS[o].dx, cols), ny = wrap(head.y + DIRS[o].dy, rows);
      if (!neck || nx !== neck.x || ny !== neck.y) return o;
    }
    return opts[0] ?? 1;
  }

  function step() {
    const want = intended();
    let got = want;
    if (Math.random() > accuracy) {
      const others = [0, 1, 2, 3].filter((d) => d !== want);
      got = others[Math.floor(Math.random() * 3)];
    }
    turns++;
    if (got === want) hits++; else flash = 1;
    const head = snake[0];
    const nx = wrap(head.x + DIRS[got].dx, cols), ny = wrap(head.y + DIRS[got].dy, rows);
    const neck = snake[1];
    if (!(neck && nx === neck.x && ny === neck.y)) {
      snake.unshift({ x: nx, y: ny });
      if (nx === target.x && ny === target.y) {
        burst = 1;
        placeTarget();
        if (snake.length > 16) snake.pop();
      } else snake.pop();
    }
    hud.innerHTML =
      `<span>imagined <b>${DIRS[want].name}</b></span>` +
      `<span>decoded <b class="${got === want ? "ok" : "bad"}">${DIRS[got].name} ${got === want ? "✓" : "✗"}</b></span>` +
      `<span>accuracy so far <b>${Math.round((hits / turns) * 100)}%</b></span>`;
  }

  function draw(t: number) {
    ctx.clearRect(0, 0, w, h);
    const ox = (w - cols * CELL) / 2, oy = (h - rows * CELL) / 2;
    // grid of faint dots
    ctx.fillStyle = "rgba(255,255,255,0.13)";
    for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) ctx.fillRect(ox + i * CELL - 0.75, oy + j * CELL - 0.75, 1.5, 1.5);
    // target
    const tx = ox + (target.x + 0.5) * CELL, ty = oy + (target.y + 0.5) * CELL;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.save();
    ctx.shadowColor = "#f5c76b";
    ctx.shadowBlur = 18;
    ctx.fillStyle = "#f5c76b";
    ctx.beginPath(); ctx.arc(tx, ty, 5 + pulse * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(245,199,107,${0.5 * (1 - pulse)})`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(tx, ty, 10 + pulse * 8, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    // snake: dots, fading toward the tail
    snake.forEach((s, i) => {
      const a = 1 - i / (snake.length + 2);
      const x = ox + (s.x + 0.5) * CELL, y = oy + (s.y + 0.5) * CELL;
      const head = i === 0;
      ctx.fillStyle = head && flash > 0 ? `rgba(255,99,112,${0.6 + 0.4 * flash})` : `rgba(255,143,180,${0.25 + 0.75 * a})`;
      ctx.beginPath(); ctx.arc(x, y, head ? 7 : 5.5 * (0.6 + 0.4 * a), 0, Math.PI * 2); ctx.fill();
    });
    if (burst > 0) {
      const hd = snake[0];
      ctx.strokeStyle = `rgba(245,199,107,${burst})`;
      ctx.beginPath(); ctx.arc(ox + (hd.x + 0.5) * CELL, oy + (hd.y + 0.5) * CELL, 10 + (1 - burst) * 30, 0, Math.PI * 2); ctx.stroke();
    }
  }

  let last = performance.now(), acc = 0, visible = true;
  function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    while (acc > 0.24) { acc -= 0.24; step(); }
    flash = Math.max(0, flash - dt * 2.5);
    burst = Math.max(0, burst - dt * 1.8);
    draw(now / 1000);
    if (visible) requestAnimationFrame(frame);
  }

  resize();
  addEventListener("resize", resize);
  if (reduced) { step(); draw(0); return; }
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) { last = performance.now(); requestAnimationFrame(frame); }
  }).observe(canvas);
}
