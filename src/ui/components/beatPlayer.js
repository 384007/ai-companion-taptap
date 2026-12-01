/**
 * ADV dialogue box + beat player. Shared by the story screen and gallery recollection.
 * Tap while typing -> complete the line; tap when complete -> next beat.
 * Optional `voice` adapter (story / chat screen, see components/voiceBar.js): attach(beat, heroine)
 * returns the voice control for a heroine line (or null); detach() stops it when the box moves on.
 * Photo / video beats (`{ type: 'photo'|'video', who, entry }`) show a rounded media bubble in place
 * of the text; tapping the bubble calls `onOpenMedia(entry)` (the media viewer).
 */
import { el, icon } from '../dom.js';
import { typewrite } from './typewriter.js';
import { createMediaBubble } from './mediaMessage.js';

export const isMediaBeat = (b) => (b?.type === 'photo' || b?.type === 'video') && Boolean(b.entry?.url);

export function createDialogBox({ aiLabel, voice = null, onOpenMedia = null }) {
  const nameplate = el('div', { class: 'nameplate hide' });
  const text = el('div', { class: 'text narration' });
  const next = el('div', { class: 'next' }, icon('next'));
  // the one UI-level AI label of the story/chat interface: a small line in the dialog's corner
  const badge = aiLabel ? el('div', { class: 'ai-note', text: aiLabel }) : null;
  // slim in-world status header (date · time · weather · location), story mode only
  const status = el('div', { class: 'status-line hide', 'aria-label': '当前时间、天气与地点' });
  const voiceSlot = voice ? el('div', { class: 'voice-slot' }) : null;
  const root = el('div', { class: 'dialog', role: 'button', 'aria-label': '对话框，轻触继续' }, nameplate, badge, status, voiceSlot, text, next);
  let tw = null;
  let waiter = null;

  root.addEventListener('click', () => {
    if (tw && !tw.finished) return tw.complete();
    if (waiter) {
      const w = waiter;
      waiter = null;
      w();
    }
  });

  function clearVoice() {
    if (!voiceSlot) return;
    voice.detach();
    voiceSlot.replaceChildren();
  }

  function showMedia(beat, heroine) {
    tw = null;
    const who = !beat.who || beat.who === '@heroine' ? heroine.name : beat.who;
    nameplate.textContent = who;
    nameplate.classList.remove('hide');
    nameplate.classList.toggle('other', who !== heroine.name);
    text.className = 'text media';
    text.replaceChildren(createMediaBubble(beat.entry, { onOpen: onOpenMedia }));
    next.classList.add('show');
    return Promise.resolve();
  }

  function show(beat, heroine, msPerChar) {
    clearVoice();
    if (isMediaBeat(beat)) return showMedia(beat, heroine);
    const isLine = beat.type === 'line';
    const who = beat.who === '@heroine' ? heroine.name : beat.who;
    nameplate.textContent = isLine ? who : '';
    nameplate.classList.toggle('hide', !isLine);
    nameplate.classList.toggle('other', isLine && who !== heroine.name);
    text.className = `text ${isLine ? 'line' : 'narration'}`;
    next.classList.remove('show');
    tw = typewrite(text, beat.text, msPerChar);
    if (voiceSlot) {
      const ctl = voice.attach(beat, heroine);
      if (ctl) voiceSlot.append(ctl);
    }
    tw.done.then(() => next.classList.add('show'));
    return tw.done;
  }

  function waitTap() {
    return new Promise((r) => (waiter = r));
  }

  return {
    root,
    show,
    /** Show (or hide with a falsy value) the status header line above the text. */
    setStatus(line) {
      status.textContent = line || '';
      status.classList.toggle('hide', !line);
    },
    /**
     * Play beats. With holdLast, resolves once the last beat is fully typed (box stays up for input).
     * `{ type: 'scene', sceneTag }` beats show nothing; they are handed to onBeat (the stage switches).
     */
    async play(beats, heroine, { msPerChar = 38, holdLast = false, onBeat } = {}) {
      let lastText = -1;
      const shown = (b) => b.type !== 'scene' && (!['photo', 'video'].includes(b.type) || isMediaBeat(b));
      beats.forEach((b, i) => shown(b) && (lastText = i));
      for (let i = 0; i < beats.length; i++) {
        onBeat?.(beats[i], i);
        if (!shown(beats[i])) continue;
        await show(beats[i], heroine, msPerChar);
        const last = i === lastText;
        if (last && holdLast) {
          next.classList.remove('show');
          return;
        }
        await waitTap();
        if (last) return;
      }
    },
    /** Stop any voice and remove its control (screen leave). */
    clearVoice,
    thinking(label) {
      tw?.complete();
      clearVoice();
      nameplate.classList.add('hide');
      next.classList.remove('show');
      text.className = 'text narration';
      text.replaceChildren(el('span', { class: 'thinking' }, el('i'), el('i'), el('i')), el('span', { style: { marginLeft: '10px', fontSize: '13px' }, text: label }));
    },
  };
}
