/**
 * Voice service（语音条）: turns (heroineId, spoken text) into a playable clip through the backend
 * adapter, so live and mock share one path.
 *
 *   live: backend.fetchVoice -> POST {llm.baseUrl}/v1/tts -> MP3 blob -> object URL  { kind:'audio', url }
 *   mock: backend.fetchVoice -> { synth:true } -> the device's speechSynthesis      { kind:'speech', text, lang }
 *
 * Rules:
 *   - session cache keyed by heroineId + text hash: a line is requested at most once per session
 *     (failures are cached too, so a 502 is not retried on every tap);
 *   - never throws: any failure resolves to null and marks the line voice-unavailable;
 *   - `available` is false when there is no playback path (mock mode without speechSynthesis), and
 *     the UI then shows no voice controls at all.
 */
import { hashStr } from '../core/util.js';
import { VOICE_MAX_CHARS } from './spoken.js';

/** Object URL for an audio blob (playback only; never offered as a download). */
function defaultAudioUrl(blob) {
  const U = globalThis.URL;
  return U && typeof U.createObjectURL === 'function' ? U.createObjectURL(blob) : null;
}

export function speechSupported(g = globalThis) {
  return Boolean(g.speechSynthesis && typeof g.speechSynthesis.speak === 'function' && typeof g.SpeechSynthesisUtterance === 'function');
}

/** 「语音自动播放」: off unless the player turned it on (saves from before the setting -> off). */
export const voiceAutoplayOn = (settings) => settings?.voiceAutoplay === true;

export function voiceKey(heroineId, text) {
  const t = String(text ?? '');
  return `${heroineId}|${t.length}:${hashStr(t).toString(36)}`;
}

export function createVoiceService({ backend, cfg = {}, hasSpeech = () => speechSupported(), toAudioUrl = defaultAudioUrl, enabled = true } = {}) {
  const vcfg = { maxChars: VOICE_MAX_CHARS, lang: 'zh-CN', ...(cfg.voice || {}) };
  const live = backend?.mode === 'live';
  const cache = new Map(); // key -> Promise<clip | null>
  const unavailable = new Set();
  let requests = 0;

  const isAvailable = () => Boolean(enabled && vcfg.enabled !== false && backend && typeof backend.fetchVoice === 'function' && (live || hasSpeech()));

  async function load(heroineId, text) {
    try {
      requests += 1;
      const r = await backend.fetchVoice(heroineId, text);
      if (r?.blob) {
        const url = toAudioUrl(r.blob);
        return url ? { kind: 'audio', url, heroineId, text } : null;
      }
      if (r?.synth && hasSpeech()) return { kind: 'speech', text, lang: vcfg.lang, rate: vcfg.speechRate || 1, heroineId };
      return null;
    } catch {
      return null; // network, 4xx/5xx, unsupported: silent
    }
  }

  /**
   * Clip for a line, or null (no voice). Resolves, never rejects. Same (heroineId, text) -> the same
   * promise for the rest of the session.
   */
  const norm = (text) => Array.from(String(text ?? '').trim()).slice(0, vcfg.maxChars).join('');

  function fetchVoice(heroineId, text) {
    const t = norm(text);
    if (!heroineId || !t || !isAvailable()) return Promise.resolve(null);
    const key = voiceKey(heroineId, t);
    if (!cache.has(key)) {
      cache.set(
        key,
        load(heroineId, t).then((clip) => {
          if (!clip) unavailable.add(key);
          return clip;
        }),
      );
    }
    return cache.get(key);
  }

  /**
   * Message-level helper: `msg = { heroineId, spoken }`. Sets msg.voiceState to 'loading', then
   * 'ready' or 'unavailable'; resolves to the clip or null. Never throws.
   */
  async function loadFor(msg) {
    if (!msg?.spoken) {
      if (msg) msg.voiceState = 'unavailable';
      return null;
    }
    msg.voiceState = 'loading';
    const clip = await fetchVoice(msg.heroineId, msg.spoken);
    msg.voiceState = clip ? 'ready' : 'unavailable';
    return clip;
  }

  return {
    get mode() {
      return live ? 'live' : 'mock';
    },
    get available() {
      return isAvailable();
    },
    /** Requests sent to the backend this session (cache hits do not count). */
    get requests() {
      return requests;
    },
    fetchVoice,
    loadFor,
    isUnavailable: (heroineId, text) => unavailable.has(voiceKey(heroineId, norm(text))),
  };
}
