/**
 * In-chat photo / video messages (supplement 5): a rounded media bubble for the chat stream (dialog
 * box and 对话记录), and the plain video player shared with the media library viewer.
 *
 * Compliance: no visible mark on the image (the page-level AI label covers it), no download /
 * export / picture-in-picture entry points, and no long-press "save image" (the image itself takes
 * no pointer events; the game root also blocks the context menu).
 */
import { el, icon } from '../dom.js';
import { getScene } from '../../data/scenes.js';

/** Same player settings as the media library: plain controls, no download, no PiP, no casting. */
export const VIDEO_PLAYER_ATTRS = Object.freeze({ controls: true, playsinline: true, controlslist: 'nodownload noremoteplayback', disablepictureinpicture: true });

export function createVideoPlayer(entry, { autoplay = false, cls = '' } = {}) {
  return el('video', {
    ...VIDEO_PLAYER_ATTRS,
    class: cls || undefined,
    src: entry.url,
    poster: entry.poster || undefined,
    preload: autoplay ? 'auto' : 'metadata',
    autoplay: autoplay || undefined,
    muted: autoplay || undefined,
  });
}

/**
 * Rounded bubble for a photo / video message. Tap -> onOpen(entry) (the media viewer); the tap
 * never advances the dialog. A video bubble shows its poster with a play mark.
 */
export function createMediaBubble(entry, { onOpen = null, compact = false } = {}) {
  const video = entry?.kind === 'video';
  const bg = el('div', { class: 'cm-bg', style: { backgroundImage: getScene(entry?.scene).gradient } });
  const src = video ? entry.poster : entry?.url;
  const img = src ? el('img', { class: 'cm-img', src, alt: '', draggable: 'false', decoding: 'async', loading: 'lazy' }) : null;
  img?.addEventListener('error', () => img.classList.add('hide'));
  const root = el(
    'button',
    { type: 'button', class: `chat-media ${video ? 'video' : 'photo'}${compact ? ' compact' : ''}`, 'aria-label': video ? '视频消息，轻触播放' : '照片消息，轻触查看大图' },
    bg,
    img,
    video ? el('span', { class: 'cm-play', 'aria-hidden': 'true' }, icon('play')) : null,
  );
  root.addEventListener('click', (e) => {
    e.stopPropagation?.();
    onOpen?.(entry);
  });
  return root;
}
