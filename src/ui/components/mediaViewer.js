/**
 * Media viewer for in-chat photo / video messages: one item, large, in a sheet — the same layout
 * as the media library viewer (gallery). Photos fall back to the scene gradient when the file is
 * missing; videos use the plain player with the library's settings (no download, no PiP).
 * Closing: the × button in the sheet header, a tap on the backdrop, or a tap beside the photo.
 */
import { el } from '../dom.js';
import { getScene } from '../../data/scenes.js';
import { firstLoadable } from './portrait.js';
import { sheet } from './overlays.js';
import { createVideoPlayer } from './mediaMessage.js';

export function openMediaViewer(entry, { caption = '', title = '相 册' } = {}) {
  const video = entry.kind === 'video';
  const body = video ? createVideoPlayer(entry, { autoplay: true }) : el('div', { class: 'scene', style: { position: 'absolute', inset: '0', backgroundImage: getScene(entry.scene).gradient } });
  const box = el('div', { class: 'media-viewer' }, body, caption ? el('div', { class: 'cap', text: caption }) : null);
  if (!video) {
    firstLoadable([entry.url]).then((src) => {
      if (!src) return;
      const img = el('img', { alt: '', draggable: 'false', decoding: 'async' });
      img.src = src;
      box.insertBefore(img, box.children[1] || null);
      requestAnimationFrame(() => img.classList.add('loaded'));
    });
  }
  // explicit × in the header; the backdrop and the margin around the photo close it as well
  const wrap = el('div', { class: 'media-viewer-wrap' }, box);
  const sh = sheet(title, wrap, { closeButton: true });
  wrap.addEventListener('click', (e) => e.target === wrap && sh.close());
  return sh;
}
