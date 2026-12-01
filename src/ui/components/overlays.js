/** Toasts, modals, bottom sheets, heart-event celebration and episode title cards. */
import { el, icon, wait } from '../dom.js';
import { createParticles } from './particles.js';

let host = null;
let toastWrap = null;

export function initOverlays(appRoot) {
  host = appRoot;
  toastWrap = el('div', { class: 'toast-wrap' });
  host.append(toastWrap);
}

export function toast(content, ms = 2400) {
  const t = el('div', { class: 'toast' });
  if (typeof content === 'string') t.textContent = content;
  else t.append(content);
  toastWrap.append(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 400);
  }, ms);
}

function mountOverlay(child, { dismissOnBackdrop = true, onDismiss } = {}) {
  const ov = el('div', { class: 'overlay' }, child);
  const close = () => {
    ov.classList.remove('show');
    setTimeout(() => ov.remove(), 320);
  };
  if (dismissOnBackdrop) ov.addEventListener('click', (e) => e.target === ov && (close(), onDismiss?.()));
  host.append(ov);
  requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('show')));
  return { ov, close };
}

/**
 * modal({ title, body, actions:[{label, kind:'gold'|'ghost', value}] }) -> Promise<value|null>
 */
export function modal({ title, body, actions = [{ label: '好的', kind: 'gold', value: true }], dismissible = true }) {
  return new Promise((resolve) => {
    const box = el('div', { class: 'modal glass' }, el('h3', { text: title }), body ? (typeof body === 'string' ? el('p', { text: body }) : body) : null);
    const acts = el('div', { class: 'actions' });
    box.append(acts);
    const { close } = mountOverlay(box, { dismissOnBackdrop: dismissible, onDismiss: () => resolve(null) });
    for (const a of actions) {
      const b = el('button', { class: `btn btn-${a.kind || 'ghost'} btn-block`, text: a.label });
      b.addEventListener('click', async () => {
        if (a.onClick) {
          b.disabled = true;
          const keep = await a.onClick(b);
          b.disabled = false;
          if (keep === 'keep') return;
        }
        close();
        resolve(a.value);
      });
      acts.append(b);
    }
  });
}

/**
 * Bottom sheet. Tapping the backdrop outside it closes it. `closeButton: true` adds an explicit ×
 * in the header (the media viewer, whose content can fill the whole sheet, always has one).
 */
export function sheet(title, content, { closeButton = false, onClose } = {}) {
  let close = () => {};
  const done = () => (close(), onClose?.());
  const x = closeButton ? el('button', { class: 'sheet-close', type: 'button', 'aria-label': '关闭', on: { click: (e) => (e.stopPropagation?.(), done()) } }, icon('close')) : null;
  const s = el('div', { class: 'sheet' }, el('div', { class: 'grab' }), el('div', { class: 'sheet-title', text: title }), x, content);
  const m = mountOverlay(s, { onDismiss: onClose });
  close = m.close;
  return { close: done, root: s, overlay: m.ov };
}

/** Full-screen stage-up celebration. Resolves on tap (or after a while). */
export async function celebrate({ stageName, eventTitle }) {
  const canvas = el('canvas', { class: 'particles' });
  const root = el(
    'div',
    { class: 'celebrate' },
    canvas,
    el('div', { class: 'ring' }, icon('heart')),
    el('div', { class: 'k', text: 'HEART  EVENT' }),
    el('div', { class: 'stage-big gold-text', text: stageName }),
    el('div', { class: 'ev', text: `心动事件 ·「${eventTitle}」` }),
    el('div', { class: 'tap', text: '轻触继续' }),
  );
  host.append(root);
  requestAnimationFrame(() => root.classList.add('show'));
  const fx = createParticles(canvas, { mode: 'burst', count: 0 }).start();
  setTimeout(() => fx.burst(90), 250);
  setTimeout(() => fx.burst(50), 900);
  await wait(900);
  await Promise.race([new Promise((r) => root.addEventListener('click', r, { once: true })), wait(6000)]);
  root.classList.remove('show');
  await wait(500);
  fx.stop();
  root.remove();
}

/**
 * Episode transition: "第N话 完" + summary (+ the results screen for written episodes: rating
 * S/A/B, affection gained, flags she remembers; or the cold ending), then the next episode.
 */
export async function episodeCard({ closed, opened, result }) {
  const res = result
    ? result.outcome === 'complete'
      ? el(
          'div',
          { class: `ep-result r-${String(result.rating).toLowerCase()}` },
          el('div', { class: 'grade', text: result.rating }),
          el('div', { class: 'k', text: '目标达成 · 评级' }),
          el('div', { class: 'stats' }, `本集好感 ${result.gained >= 0 ? '+' : ''}${result.gained}`, result.bonusFlags?.length ? ` · 她记得：${result.bonusFlags.join('、')}` : ''),
        )
      : el('div', { class: 'ep-result cold' }, el('div', { class: 'grade', text: '冷' }), el('div', { class: 'k', text: '本集冷场收尾' }), el('div', { class: 'stats', text: `本集好感 ${result.gained >= 0 ? '+' : ''}${result.gained} · 故事转向了另一条线` }))
    : null;
  const root = el(
    'div',
    { class: 'ep-card' },
    el('div', { class: 'eyebrow', text: `EPISODE ${closed.index}` }),
    el('div', { class: 'title-m serif', style: { marginTop: '10px' }, text: `「${closed.title}」` }),
    el('div', { class: 'end', style: { marginTop: '10px' }, text: '— 完 —' }),
    res,
    el('div', { class: 'sum', text: closed.summary }),
    el('div', { class: 'line' }),
    el('div', { class: 'eyebrow', text: `NEXT · 第${opened.index}话` }),
    el('div', { class: 'title-l gold-text next-ep', text: opened.title }),
    opened.goal ? el('div', { class: 'goal', text: `本集目标：${opened.goal}` }) : null,
    el('div', { class: 'faint', style: { marginTop: '36px', fontSize: '12px', letterSpacing: '.4em' }, text: '轻触继续' }),
  );
  host.append(root);
  requestAnimationFrame(() => root.classList.add('show'));
  await wait(800);
  await Promise.race([new Promise((r) => root.addEventListener('click', r, { once: true })), wait(9000)]);
  root.classList.remove('show');
  await wait(600);
  root.remove();
}

/** Ending reached: rarity, title and summary card. Resolves on tap (or after a while). */
export async function endingCard({ rarity, rarityLabel, title, summary }) {
  const canvas = el('canvas', { class: 'particles' });
  const root = el(
    'div',
    { class: `celebrate ending-card r-${String(rarity).toLowerCase()}` },
    canvas,
    el('div', { class: 'rarity', text: rarity }),
    el('div', { class: 'k', text: `ENDING · ${rarityLabel || ''}` }),
    el('div', { class: 'stage-big gold-text', text: title }),
    el('div', { class: 'ev', text: summary }),
    el('div', { class: 'tap', text: '轻触继续' }),
  );
  host.append(root);
  requestAnimationFrame(() => root.classList.add('show'));
  const fx = createParticles(canvas, { mode: 'burst', count: 0 }).start();
  setTimeout(() => fx.burst(rarity === 'SSR' ? 120 : 60), 250);
  await wait(900);
  await Promise.race([new Promise((r) => root.addEventListener('click', r, { once: true })), wait(8000)]);
  root.classList.remove('show');
  await wait(500);
  fx.stop();
  root.remove();
}
