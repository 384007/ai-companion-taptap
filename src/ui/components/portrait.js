/**
 * Portrait with graceful fallback: an elegant gradient placeholder with the heroine's initials is
 * rendered immediately; candidate images are probed in order and faded in only if one loads.
 * A broken-image icon can never appear because <img> is only inserted after a successful load.
 */
import { el } from '../dom.js';

const probeCache = new Map(); // src -> Promise<boolean>
const PROBE_TIMEOUT_MS = 6000;

export function probe(src) {
  if (!src) return Promise.resolve(false);
  if (!probeCache.has(src)) {
    probeCache.set(
      src,
      new Promise((resolve) => {
        const img = new Image();
        // a stalled request must never block the story: treat it as missing after PROBE_TIMEOUT_MS
        const timer = setTimeout(() => {
          probeCache.delete(src);
          resolve(false);
        }, PROBE_TIMEOUT_MS);
        img.onload = () => (clearTimeout(timer), resolve(img.naturalWidth > 0));
        img.onerror = () => (clearTimeout(timer), resolve(false));
        img.decoding = 'async';
        img.src = src;
      }),
    );
  }
  return probeCache.get(src);
}

export async function firstLoadable(srcs) {
  for (const s of srcs.filter(Boolean)) if (await probe(s)) return s;
  return null;
}

export function initials(heroine) {
  return (heroine.pinyin || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase())
    .join(' · ');
}

/**
 * @param {object} heroine
 * @param {object} opts { srcs?: string[], small?: boolean, alt?: string }
 *   default sources: [heroine.portrait, heroine.portraitFallback]
 */
export function createPortrait(heroine, { srcs, small = false } = {}) {
  const given = heroine.name.length > 2 ? heroine.name.slice(-2) : heroine.name.slice(1) || heroine.name;
  const ph = el('div', { class: 'ph', style: { '--ph-from': heroine.theme?.from, '--ph-to': heroine.theme?.to } }, el('div', { class: 'ph-name', text: given }), el('div', { class: 'ph-initials', text: initials(heroine) }));
  ph.style.setProperty('--ph-from', heroine.theme?.from || '#2a2030');
  ph.style.setProperty('--ph-to', heroine.theme?.to || '#8a6a4a');
  const inner = el('div', { class: 'portrait-inner', style: { position: 'absolute', inset: '0' } }, ph);
  const root = el('div', { class: `portrait${small ? ' small' : ''}` }, inner);
  let token = 0;

  async function setSources(list) {
    const my = ++token;
    const src = await firstLoadable(list);
    if (my !== token) return;
    inner.querySelectorAll('img').forEach((i) => i.remove());
    if (!src) return;
    const img = el('img', { alt: heroine.name, draggable: 'false' });
    img.src = src;
    inner.append(img);
    requestAnimationFrame(() => img.classList.add('loaded'));
  }
  // remote heroines may carry an absolute portrait URL; the bundled image is the fallback
  setSources(srcs || [heroine.portrait, heroine.portraitFallback]);
  root.setSources = setSources;
  return root;
}
