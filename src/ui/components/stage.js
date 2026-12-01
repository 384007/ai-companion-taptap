/**
 * Layered portrait stage: background scene layer + heroine figure layer + vignette + ambient particles.
 * setScene(tag) cross-fades backgrounds; setFigure(srcs) swaps portrait art (e.g. heart-event CG);
 * setMood(tag) applies a subtle grade. Parallax follows pointer / device tilt when ambient motion is on.
 */
import { el } from '../dom.js';
import { getScene } from '../../data/scenes.js';
import { createPortrait, firstLoadable } from './portrait.js';
import { createParticles } from './particles.js';

function sceneLayer(tag) {
  const sc = getScene(tag);
  const layer = el('div', { class: 'bg', style: { backgroundImage: sc.gradient } });
  firstLoadable([sc.image]).then((src) => {
    if (!src) return;
    const img = el('img', { alt: '', draggable: 'false' });
    img.src = src;
    layer.append(img);
    requestAnimationFrame(() => img.classList.add('loaded'));
  });
  return layer;
}

export function createStage(heroine, { sceneTag, particles = true, ambient = true, figureSrcs } = {}) {
  const bgHost = el('div', { style: { position: 'absolute', inset: '0' } });
  const fig = el('div', { class: 'fig' });
  const portrait = createPortrait(heroine, { srcs: figureSrcs || [heroine.portrait, heroine.portraitFallback] });
  fig.append(portrait);
  const canvas = el('canvas', { class: 'particles' });
  const root = el('div', { class: 'stage' }, bgHost, fig, el('div', { class: 'vignette' }), canvas);
  let currentTag = null;
  let fx = null;
  let currentMedia = ''; // url of the library photo on the figure layer ('' = portrait)
  let videoEl = null;

  function setScene(tag) {
    if (!tag || tag === currentTag) return;
    currentTag = tag;
    const next = sceneLayer(tag);
    next.classList.add('out');
    bgHost.append(next);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        next.classList.remove('out');
        const olds = [...bgHost.children].filter((c) => c !== next);
        olds.forEach((o) => o.classList.add('out'));
        setTimeout(() => olds.forEach((o) => o.remove()), 1200);
      }),
    );
  }

  function setMood(mood) {
    fig.className = `fig mood-${mood || 'neutral'}`;
  }

  async function setFigure(srcs) {
    fig.classList.add('out');
    await new Promise((r) => setTimeout(r, 450));
    // wait for the new art briefly; if it is slow, show the placeholder and let the image fade in later
    await Promise.race([portrait.setSources(srcs), new Promise((r) => setTimeout(r, 700))]);
    fig.classList.remove('out');
  }

  /**
   * Show a media-library entry on the figure layer. Photo: swapped in (portrait stays as the
   * fallback while it loads / if it fails). Video: muted inline playback over the figure, removed
   * when it ends or fails. null -> back to the portrait. Media is only requested when shown.
   */
  function clearVideo() {
    if (!videoEl) return;
    videoEl.pause?.();
    videoEl.remove();
    videoEl = null;
  }
  async function showMedia(entry) {
    if (entry?.kind === 'video') {
      clearVideo();
      const v = el('video', { class: 'fig-video', muted: true, playsinline: true, autoplay: true, preload: 'auto', poster: entry.poster || undefined });
      v.muted = true;
      v.setAttribute('playsinline', '');
      v.addEventListener('loadeddata', () => v.classList.add('loaded'), { once: true });
      v.addEventListener('error', () => v === videoEl && clearVideo(), { once: true });
      v.addEventListener('ended', () => v === videoEl && clearVideo(), { once: true });
      v.src = entry.url;
      videoEl = v;
      fig.append(v);
      return;
    }
    clearVideo();
    const url = entry?.url || '';
    if (url === currentMedia) return;
    currentMedia = url;
    await setFigure(url ? [url, heroine.portrait, heroine.portraitFallback] : [heroine.portrait, heroine.portraitFallback]);
  }

  // parallax
  const onMove = (e) => {
    const r = root.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    const y = ((e.clientY - r.top) / r.height - 0.5) * 2;
    root.style.setProperty('--px', x.toFixed(3));
    root.style.setProperty('--py', y.toFixed(3));
  };
  const onTilt = (e) => {
    if (e.gamma == null) return;
    root.style.setProperty('--px', Math.max(-1, Math.min(1, e.gamma / 25)).toFixed(3));
    root.style.setProperty('--py', Math.max(-1, Math.min(1, (e.beta - 45) / 30)).toFixed(3));
  };
  if (ambient) {
    root.addEventListener('pointermove', onMove);
    globalThis.addEventListener?.('deviceorientation', onTilt);
  }

  setScene(sceneTag || heroine.opening.sceneTag);
  if (particles) requestAnimationFrame(() => (fx = createParticles(canvas, { count: 22 }).start()));

  return {
    root,
    setScene,
    setMood,
    setFigure,
    showMedia,
    get sceneTag() {
      return currentTag;
    },
    destroy() {
      clearVideo();
      fx?.stop();
      globalThis.removeEventListener?.('deviceorientation', onTilt);
    },
  };
}
