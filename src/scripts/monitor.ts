// Patient-monitor style sweep behind the name: three traces (EEG, ECG,
// respiration) drawn left to right, with an erase gap ahead of the sweep.

import { ecg, eeg, resp } from "./signals";

interface Trace {
  fn: (t: number) => number;
  row: number; // vertical position, 0..1
  amp: number; // px
  alpha: number;
  speed: number; // seconds of signal per sweep pixel
}

export function initMonitor(canvas: HTMLCanvasElement, reduced: boolean) {
  const ctx = canvas.getContext("2d")!;
  const traces: Trace[] = [
    { fn: eeg, row: 0.2, amp: 10, alpha: 0.28, speed: 1 / 160 },
    { fn: ecg, row: 0.55, amp: 34, alpha: 0.75, speed: 1 / 220 },
    { fn: resp, row: 0.86, amp: 9, alpha: 0.22, speed: 1 / 120 },
  ];
  let w = 0, h = 0, dpr = 1;
  let buffers: Float32Array[] = [];
  let x = 0;
  let t = 0;
  let last = performance.now();

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // prefill so the band is never empty, then the sweep overwrites it
    buffers = traces.map((tr) => {
      const b = new Float32Array(Math.ceil(w));
      for (let i = 0; i < b.length; i++) b[i] = tr.fn((i - b.length) * tr.speed);
      return b;
    });
    x = 0;
    t = 0;
    if (reduced) draw(-1);
  }

  function draw(head: number) {
    ctx.clearRect(0, 0, w, h);
    traces.forEach((tr, k) => {
      const buf = buffers[k];
      const y0 = tr.row * h;
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i < buf.length; i++) {
        const v = buf[i];
        if (Number.isNaN(v)) { pen = false; continue; }
        const y = y0 - v * tr.amp;
        if (!pen) { ctx.moveTo(i, y); pen = true; } else ctx.lineTo(i, y);
      }
      ctx.strokeStyle = `rgba(255,255,255,${tr.alpha})`;
      ctx.lineWidth = k === 1 ? 1.4 : 1;
      ctx.stroke();
      if (head >= 0 && !Number.isNaN(buf[head])) {
        const y = y0 - buf[head] * tr.amp;
        ctx.save();
        ctx.shadowColor = "rgba(255,255,255,0.9)";
        ctx.shadowBlur = 10;
        ctx.fillStyle = `rgba(255,255,255,${Math.min(1, tr.alpha + 0.3)})`;
        ctx.beginPath();
        ctx.arc(head, y, k === 1 ? 2 : 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    });
  }

  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const pxPerSec = 150;
    const steps = Math.max(1, Math.round(dt * pxPerSec));
    for (let s = 0; s < steps; s++) {
      t += 1 / pxPerSec;
      x = (x + 1) % Math.max(1, Math.floor(w));
      traces.forEach((tr, k) => {
        buffers[k][x] = tr.fn(t * (tr.speed * pxPerSec));
        for (let g = 1; g <= 28; g++) buffers[k][(x + g) % buffers[k].length] = NaN; // erase gap
      });
    }
    draw(x);
    if (visible) raf = requestAnimationFrame(frame);
  }

  let raf = 0;
  let visible = true;
  resize();
  window.addEventListener("resize", resize);
  if (!reduced) {
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) { last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }
    }).observe(canvas);
  }
}
