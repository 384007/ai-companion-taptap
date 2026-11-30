import { el, icon } from '../dom.js';
import { createParticles } from '../components/particles.js';
import { toast } from '../components/overlays.js';

export function splashScreen(ctx) {
  const { cfg } = ctx;
  const canvas = el('canvas');
  const start = el('div', { class: 'start', text: '轻 触 开 始' });
  const root = el(
    'div',
    { class: 'splash', 'aria-label': '开始游戏' },
    canvas,
    el(
      'div',
      { class: 'logo-wrap' },
      el('div', { class: 'logo-ring' }, icon('heartLine')),
      el('div', { class: 'title-xl gold-text', text: cfg.app.title }),
      el('div', { class: 'eyebrow', style: { marginTop: '12px' }, text: cfg.app.subtitle }),
      el('div', { class: 'tagline', text: '她在等你的下一句话' }),
    ),
    start,
    el('div', { class: 'health' }, el('div', { text: cfg.compliance.healthNotice.slice(0, 2).join('  ') }), el('div', { text: cfg.compliance.healthNotice.slice(2).join('  ') }), el('div', { style: { marginTop: '6px' }, text: cfg.compliance.aiDisclaimer })),
  );
  let fx;
  const shownAt = Date.now();
  let leaving = false;
  // ctx.ready settles once the registry + cloud save handshake finished (or timed out / offline)
  const ready = Promise.resolve(ctx.ready).then(
    (r) => r,
    () => null,
  );
  root.addEventListener('click', async () => {
    if (leaving || Date.now() - shownAt < cfg.ui.splashMinMs) return;
    leaving = true;
    start.textContent = '同 步 存 档 中';
    const r = await ready;
    if (r?.toast) toast(r.toast);
    ctx.nav('home', {}, { dir: 'fade' });
  });
  return {
    el: root,
    onEnter() {
      if (ctx.save.settings.particles) fx = createParticles(canvas, { count: 46 }).start();
    },
    onLeave() {
      fx?.stop();
    },
  };
}
