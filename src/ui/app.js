/** Screen manager with animated transitions. Screens: (ctx, params) => { el, onEnter?, onLeave? } */
import { EV } from '../core/eventBus.js';

export function createApp(root, ctx, screens) {
  let current = null;
  let busy = false;

  async function nav(name, params = {}, { dir = 'forward' } = {}) {
    if (busy) return;
    const factory = screens[name];
    if (!factory) throw new Error(`Unknown screen ${name}`);
    busy = true;
    const next = factory(ctx, params);
    const cls = dir === 'back' ? 'back' : dir === 'fade' ? 'fade' : '';
    next.el.classList.add('screen', 'enter');
    if (cls) next.el.classList.add(cls);
    root.append(next.el);
    const prev = current;
    current = { name, ...next };
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        next.el.classList.remove('enter');
        next.el.classList.add('active');
        if (prev) {
          prev.onLeave?.();
          prev.el.classList.remove('active');
          prev.el.classList.add('leave');
          if (cls) prev.el.classList.add(cls);
          setTimeout(() => prev.el.remove(), 480);
        }
      }),
    );
    ctx.bus.emit(EV.SCREEN, { name, params });
    setTimeout(() => {
      busy = false;
      next.onEnter?.();
    }, 60);
  }

  ctx.nav = nav;
  return {
    nav,
    get current() {
      return current?.name;
    },
  };
}
