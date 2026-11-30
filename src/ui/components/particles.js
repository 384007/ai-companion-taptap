/**
 * Lightweight canvas particles: floating gold dust (ambient) or a sparkle burst (celebrations).
 * Pauses automatically when the canvas is detached; respects prefers-reduced-motion.
 */
export function createParticles(canvas, { count = 34, mode = 'dust', colors = ['#f1dcae', '#d8b77a', '#ffd9df'] } = {}) {
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let ctx = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  if (!ctx) return { start() { return this; }, burst() {}, stop() {}, resize() {} }; // no 2D canvas (old webview): skip effects
  let w = 0;
  let h = 0;
  let raf = 0;
  let parts = [];
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);

  function resize() {
    const r = canvas.getBoundingClientRect();
    w = r.width || canvas.parentElement?.clientWidth || 390;
    h = r.height || canvas.parentElement?.clientHeight || 844;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawn(burst) {
    const c = colors[Math.floor(Math.random() * colors.length)];
    if (burst) {
      const a = Math.random() * Math.PI * 2;
      const s = 1.5 + Math.random() * 4.5;
      return { x: w / 2, y: h * 0.42, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1, r: 1 + Math.random() * 2.6, life: 1, decay: 0.008 + Math.random() * 0.012, c, star: Math.random() < 0.4 };
    }
    return { x: Math.random() * w, y: h + Math.random() * h * 0.5, vx: (Math.random() - 0.5) * 0.25, vy: -(0.15 + Math.random() * 0.45), r: 0.6 + Math.random() * 1.8, life: 0.3 + Math.random() * 0.7, decay: 0, c, tw: Math.random() * Math.PI * 2, star: false };
  }

  function star(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r * 3);
    ctx.quadraticCurveTo(x, y, x + r * 3, y);
    ctx.quadraticCurveTo(x, y, x, y + r * 3);
    ctx.quadraticCurveTo(x, y, x - r * 3, y);
    ctx.quadraticCurveTo(x, y, x, y - r * 3);
    ctx.fill();
  }

  function frame() {
    if (!canvas.isConnected) return stop();
    ctx.clearRect(0, 0, w, h);
    for (const p of parts) {
      p.x += p.vx;
      p.y += p.vy;
      if (mode === 'burst') {
        p.vy += 0.04;
        p.vx *= 0.985;
        p.life -= p.decay;
      } else {
        p.tw += 0.03;
        if (p.y < -10) Object.assign(p, spawn(false), { y: h + 10 });
      }
      const alpha = mode === 'burst' ? Math.max(0, p.life) : p.life * (0.55 + 0.45 * Math.sin(p.tw));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.c;
      ctx.shadowColor = p.c;
      ctx.shadowBlur = 8;
      if (p.star) star(p.x, p.y, p.r);
      else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (mode === 'burst') parts = parts.filter((p) => p.life > 0);
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  return {
    start() {
      if (reduce) return this;
      resize();
      parts = Array.from({ length: count }, () => {
        const p = spawn(mode === 'burst');
        if (mode !== 'burst') p.y = Math.random() * h;
        return p;
      });
      if (!raf) raf = requestAnimationFrame(frame);
      return this;
    },
    burst(n = 60) {
      if (reduce) return;
      for (let i = 0; i < n; i++) parts.push(spawn(true));
      if (!raf) raf = requestAnimationFrame(frame);
    },
    stop,
    resize,
  };
}
