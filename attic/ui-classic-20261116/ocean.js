const TAU = Math.PI * 2;

function makeNoiseTile(size, seed) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const grid = 8;
  const pts = [];
  for (let i = 0; i < grid * grid; i++) pts.push(rand());
  const smooth = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * grid;
      const gy = (y / size) * grid;
      const x0 = Math.floor(gx) % grid;
      const y0 = Math.floor(gy) % grid;
      const x1 = (x0 + 1) % grid;
      const y1 = (y0 + 1) % grid;
      const fx = smooth(gx - Math.floor(gx));
      const fy = smooth(gy - Math.floor(gy));
      const a = pts[y0 * grid + x0];
      const b = pts[y0 * grid + x1];
      const c = pts[y1 * grid + x0];
      const d = pts[y1 * grid + x1];
      const v = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
      const o = (y * size + x) * 4;
      const n = Math.floor(v * 255);
      img.data[o] = n;
      img.data[o + 1] = n;
      img.data[o + 2] = n;
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function initOcean(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  const scale = 0.5;
  let w = 0;
  let h = 0;
  let motes = [];
  let shafts = [];
  const tile = makeNoiseTile(96, 20261021);
  let tilePattern = null;
  let raf = 0;
  let reduced = false;

  const rand = (a, b) => a + Math.random() * (b - a);

  function resize() {
    w = Math.max(1, Math.round(innerWidth * scale));
    h = Math.max(1, Math.round(innerHeight * scale));
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = `${innerWidth}px`;
    canvas.style.height = `${innerHeight}px`;
    tilePattern = ctx.createPattern(tile, 'repeat');
    motes = Array.from({ length: Math.round((innerWidth * innerHeight) / 26000) }, () => ({
      x: rand(0, w),
      y: rand(0, h),
      r: rand(0.35, 1.5),
      s: rand(0.03, 0.16),
      a: rand(0.05, 0.3),
      d: rand(-0.05, 0.05),
    }));
    shafts = Array.from({ length: 5 }, (_, i) => ({
      x: rand(-0.2, 1.2) * w,
      w: rand(40, 150),
      lean: rand(-0.22, 0.22),
      a: rand(0.02, 0.06),
      sp: rand(0.00006, 0.00018),
      ph: rand(0, TAU),
      depth: 0.3 + (i % 3) * 0.3,
    }));
  }

  function draw(t) {
    ctx.clearRect(0, 0, w, h);

    for (const s of shafts) {
      const sway = Math.sin(t * 0.00016 + s.ph) * w * 0.03;
      const cx = s.x + sway;
      const g = ctx.createLinearGradient(cx, 0, cx + s.lean * h, h);
      g.addColorStop(0, `rgba(196, 240, 255, ${s.a * 1.5})`);
      g.addColorStop(0.45, `rgba(150, 214, 240, ${s.a * 0.7})`);
      g.addColorStop(1, 'rgba(90, 160, 200, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx - s.w * 0.32, 0);
      ctx.lineTo(cx + s.w * 0.32, 0);
      ctx.lineTo(cx + s.lean * h + s.w * 0.85, h);
      ctx.lineTo(cx + s.lean * h - s.w * 0.85, h);
      ctx.closePath();
      ctx.fill();
    }

    if (tilePattern) {
      ctx.save();
      ctx.globalAlpha = 0.045;
      ctx.globalCompositeOperation = 'screen';
      const drift = (t * 0.004) % 96;
      ctx.translate(-drift, Math.sin(t * 0.00012) * 12);
      ctx.fillStyle = tilePattern;
      ctx.fillRect(0, 0, w + 96, h + 96);
      ctx.restore();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const m of motes) {
      m.y -= m.s;
      m.x += m.d + Math.sin(t * 0.0004 + m.y * 0.01) * 0.12;
      if (m.y < -4) {
        m.y = h + 4;
        m.x = rand(0, w);
      }
      if (m.x < -4) m.x = w + 4;
      if (m.x > w + 4) m.x = -4;
      ctx.fillStyle = `rgba(200, 238, 250, ${m.a})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    for (let i = 0; i < 3; i++) {
      const fx = ((t * (0.00004 + i * 0.000015)) % 1.6) - 0.3;
      const fy = 0.28 + i * 0.26;
      const g = ctx.createRadialGradient(fx * w, fy * h, 0, fx * w, fy * h, Math.max(w, h) * 0.5);
      g.addColorStop(0, `rgba(96, 168, 200, ${0.05 - i * 0.012})`);
      g.addColorStop(1, 'rgba(40, 90, 130, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    raf = requestAnimationFrame(draw);
  }

  function start() {
    cancelAnimationFrame(raf);
    if (reduced) {
      ctx.clearRect(0, 0, w, h);
      return;
    }
    raf = requestAnimationFrame(draw);
  }

  resize();
  addEventListener('resize', resize);
  const mq = matchMedia('(prefers-reduced-motion: reduce)');
  reduced = mq.matches;
  mq.addEventListener?.('change', (e) => {
    reduced = e.matches;
    start();
  });
  start();

  return { stop: () => cancelAnimationFrame(raf) };
}
