/**
 * Voice player: one voice at a time. Starting a new line stops the current one; tapping the line
 * that is playing pauses it, tapping again resumes. Audio clips play through an <audio> element,
 * mock clips through speechSynthesis. Every failure ends quietly in the 'idle' / 'unavailable' state.
 *
 * An item is `{ heroineId, text, onState(state, info) }`; states:
 *   'loading' -> 'playing' <-> 'paused' -> 'idle'   (or 'unavailable' when there is no clip)
 * and `onState('duration', { seconds })` once the audio metadata is known.
 *
 * Autoplay: `interacted` turns true after the first pointer / key interaction with the page
 * (browsers block audio before that); callers only auto-play after it.
 */

function pickVoice(speech, lang) {
  try {
    const voices = speech.getVoices?.() || [];
    const base = String(lang || '').toLowerCase();
    return voices.find((v) => String(v.lang).toLowerCase() === base) || voices.find((v) => String(v.lang).toLowerCase().startsWith(base.split('-')[0])) || null;
  } catch {
    return null;
  }
}

export function createVoicePlayer({ service, createAudio = () => (typeof Audio === 'function' ? new Audio() : null), speech = globalThis.speechSynthesis, Utterance = globalThis.SpeechSynthesisUtterance } = {}) {
  let current = null; // { item, clip, audio, utter, state }
  let seq = 0;
  let interacted = Boolean(globalThis.navigator?.userActivation?.hasBeenActive);

  const emit = (cur, state, info) => {
    if (state !== 'duration') cur.state = state;
    try {
      cur.item.onState?.(state, info);
    } catch {
      /* UI callback errors never break playback */
    }
  };

  function release(cur) {
    if (!cur) return;
    try {
      if (cur.audio) {
        cur.audio.onended = cur.audio.onerror = cur.audio.onloadedmetadata = null;
        cur.audio.pause?.();
      }
      if (cur.utter) {
        cur.utter.onend = cur.utter.onerror = null;
        speech?.cancel?.();
      }
    } catch {
      /* ignore */
    }
  }

  function stop() {
    const cur = current;
    current = null;
    seq += 1;
    if (!cur) return;
    release(cur);
    if (cur.state !== 'unavailable') emit(cur, 'idle');
  }

  function playClip(cur, clip) {
    const done = () => {
      if (current !== cur) return;
      current = null;
      release(cur);
      emit(cur, 'idle');
    };
    if (clip.kind === 'audio') {
      const a = createAudio();
      if (!a) return emit(cur, 'unavailable');
      cur.audio = a;
      a.preload = 'auto';
      a.onloadedmetadata = () => Number.isFinite(a.duration) && a.duration > 0 && emit(cur, 'duration', { seconds: Math.max(1, Math.round(a.duration)) });
      a.onended = done;
      a.onerror = () => {
        if (current !== cur) return;
        current = null;
        emit(cur, 'unavailable');
      };
      a.src = clip.url;
      emit(cur, 'playing');
      Promise.resolve()
        .then(() => a.play())
        .catch(() => done()); // autoplay policy / decode failure: back to idle, no dialog
      return;
    }
    if (clip.kind === 'speech' && speech && typeof Utterance === 'function') {
      try {
        const u = new Utterance(clip.text);
        u.lang = clip.lang || 'zh-CN';
        u.rate = clip.rate || 1;
        const v = pickVoice(speech, u.lang);
        if (v) u.voice = v;
        u.onend = done;
        u.onerror = done;
        cur.utter = u;
        speech.cancel?.();
        speech.speak(u);
        emit(cur, 'playing');
      } catch {
        current = null;
        emit(cur, 'unavailable');
      }
      return;
    }
    current = null;
    emit(cur, 'unavailable');
  }

  /** Start `item` (stopping whatever plays). Resolves once playback started or failed; never throws. */
  async function play(item) {
    stop();
    const mine = ++seq;
    const cur = { item, state: 'loading' };
    current = cur;
    emit(cur, 'loading');
    const clip = await service.fetchVoice(item.heroineId, item.text);
    if (mine !== seq || current !== cur) return; // superseded while loading
    if (!clip) {
      current = null;
      return emit(cur, 'unavailable');
    }
    cur.clip = clip;
    playClip(cur, clip);
  }

  /** Tap handler: play / pause / resume this item. */
  function toggle(item) {
    const cur = current;
    if (!cur || cur.item !== item) return play(item);
    try {
      if (cur.state === 'playing') {
        if (cur.audio) cur.audio.pause();
        else speech?.pause?.();
        emit(cur, 'paused');
      } else if (cur.state === 'paused') {
        if (cur.audio) Promise.resolve(cur.audio.play()).catch(() => stop());
        else speech?.resume?.();
        emit(cur, 'playing');
      }
    } catch {
      stop();
    }
    return Promise.resolve();
  }

  return {
    play,
    toggle,
    stop,
    isCurrent: (item) => current?.item === item,
    get state() {
      return current?.state || 'idle';
    },
    get interacted() {
      return interacted;
    },
    markInteracted() {
      interacted = true;
    },
  };
}
