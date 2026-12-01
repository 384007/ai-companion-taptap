/**
 * Voice UI（语音条）for heroine lines in the dialog box.
 *   voice-worthy line (beat.voice === true): WeChat-style bubble — speaker icon, animated bars while
 *     playing, duration in seconds (audio metadata once loaded, ~4.5 chars/sec estimate before);
 *   any other heroine line: a small speaker button in the dialog's corner, fetched on demand.
 * Tap toggles play / pause. Loading shows a pulse; a line without voice hides its control.
 * Player lines, narration and other speakers never get voice UI (spokenTextForBeat returns null).
 */
import { el, icon } from '../dom.js';
import { spokenTextForBeat, estimateSeconds } from '../../voice/spoken.js';

export function createVoiceControl({ player, heroineId, text, worthy = false, cps }) {
  let seconds = estimateSeconds(text, cps);
  const dur = worthy ? el('span', { class: 'vdur', text: `${seconds}″` }) : null;
  const bars = worthy ? el('span', { class: 'vbars', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')) : null;
  const label = () => (worthy ? `语音 ${seconds} 秒，轻触播放或暂停` : '播放语音');
  const root = el('button', { class: worthy ? 'voice-bubble' : 'voice-btn', type: 'button', 'aria-label': label() }, icon('voice'), bars, dur);
  const item = { heroineId, text, onState };

  function onState(state, info) {
    if (state === 'duration') {
      seconds = info.seconds;
      if (dur) dur.textContent = `${seconds}″`;
      root.setAttribute('aria-label', label());
      return;
    }
    root.classList.toggle('loading', state === 'loading');
    root.classList.toggle('playing', state === 'playing');
    root.classList.toggle('paused', state === 'paused');
    if (state === 'unavailable') root.classList.add('unavailable');
  }

  root.addEventListener('click', (e) => {
    e.stopPropagation(); // a tap on the voice control never advances the dialog
    player.markInteracted();
    if (root.classList.contains('unavailable')) return;
    player.toggle(item);
  });

  return {
    el: root,
    item,
    worthy,
    play: () => player.play(item),
    stop: () => player.isCurrent(item) && player.stop(),
  };
}

/**
 * Adapter for createDialogBox({ voice }): builds the control for each beat the box shows and stops
 * playback when the box moves on. `autoplay()` reads the 「语音自动播放」 setting.
 */
export function createDialogVoice({ player, service, heroineId, autoplay = () => false, cps }) {
  let ctl = null;
  return {
    attach(beat, heroine) {
      if (!service?.available) return null;
      const text = spokenTextForBeat(beat, heroine);
      if (!text || service.isUnavailable(heroineId, text)) return null;
      ctl = createVoiceControl({ player, heroineId, text, worthy: beat.voice === true, cps });
      if (ctl.worthy && autoplay() && player.interacted) ctl.play();
      return ctl.el;
    },
    detach() {
      ctl?.stop();
      ctl = null;
    },
    get current() {
      return ctl;
    },
  };
}
