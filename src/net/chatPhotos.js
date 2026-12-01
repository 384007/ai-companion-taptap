/**
 * Live in-chat photos (supplement 5) through the backend adapter.
 *
 *   live: backend.fetchChatPhoto -> POST {gateway}/v1/chat-photo -> { url, remaining }
 *   mock: backend.fetchChatPhoto -> { substitute: true } -> the engine sends a library photo
 *
 * Rules:
 *   - never throws: network errors, non-200, a missing / non-https url all resolve to null;
 *   - 429 { error: 'daily_cap' } (or a success reporting remaining 0) marks today as capped: no
 *     further live requests until the local day changes;
 *   - the conversation never depends on the result.
 */
import { dayKey } from '../core/util.js';

export function createChatPhotoService({ backend, now = () => Date.now(), enabled = true } = {}) {
  let cappedDay = null;
  let remaining = null;
  let requests = 0;
  const today = () => dayKey(now());
  const capped = () => cappedDay === today();
  const isAvailable = () => Boolean(enabled && backend && typeof backend.fetchChatPhoto === 'function');

  async function fetchLive({ heroineId, hint, sceneTag = '' } = {}) {
    if (!isAvailable() || !heroineId || !String(hint || '').trim() || capped()) return null;
    let r;
    try {
      requests += 1;
      r = await backend.fetchChatPhoto({ heroineId, hint, sceneTag: sceneTag || '' });
    } catch {
      return null; // offline / timeout
    }
    if (r?.ok && r.substitute) return { substitute: true };
    if (r?.status === 429 && r.error === 'daily_cap') {
      cappedDay = today();
      remaining = 0;
      return null;
    }
    if (!r?.ok || typeof r.url !== 'string' || !/^https:\/\/\S+$/i.test(r.url)) return null;
    if (Number.isInteger(r.remaining)) {
      remaining = r.remaining;
      if (remaining <= 0) cappedDay = today();
    }
    return { url: r.url, remaining: Number.isInteger(r.remaining) ? r.remaining : null };
  }

  return {
    get mode() {
      return backend?.mode === 'live' ? 'live' : 'mock';
    },
    get available() {
      return isAvailable();
    },
    /** Requests sent to the backend (a capped day sends none). */
    get requests() {
      return requests;
    },
    /** Last `remaining` the gateway reported today, or null. */
    get remaining() {
      return capped() ? 0 : remaining;
    },
    capped,
    fetchLive,
  };
}
