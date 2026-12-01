/**
 * Backend adapter INTERFACE (shared by the live HTTP adapter and the mock adapter):
 *
 *   interface Backend {
 *     mode: 'live' | 'mock'
 *     fetchRegistry(): Promise<{ version, heroines: object[], stories?: object[] }>
 *     getSave(playerId): Promise<object | null>          // null when the server answers 404
 *     putSave(playerId, save, { keepalive? }): Promise<{ ok: true, updatedAt? }>
 *     reportAdReward(playerId, placement): Promise<{ ok, balance?, unsupported? }>
 *     fetchMedia(heroineId): Promise<{ photos[], videos[] } | null>   // null = no endpoint / none
 *     fetchVoice(heroineId, text): Promise<{ blob, type } | { synth: true }>
 *         // live: POST {llm.baseUrl}/v1/tts -> audio/mpeg blob; mock: { synth: true } = speak it on
 *         // the device (speechSynthesis). Throws BackendError on HTTP errors (400/401/502) and outages.
 *     fetchChatPhoto({ heroineId, hint, sceneTag }): Promise<{ ok, status, url?, remaining?, error? } | { ok: true, substitute: true }>
 *         // live: POST {base}/v1/chat-photo; never throws for HTTP statuses (429 daily_cap is a
 *         // normal answer), throws BackendError(offline) on outages. mock: { substitute: true } =
 *         // use one of her library photos instead.
 *   }
 *
 * Errors are thrown as BackendError; `offline: true` marks network failures and timeouts.
 */
import { BackendError, apiUrl, backendHeaders, requestJson, requestBinary, ttsRequest, chatPhotoRequest } from './http.js';

export function createHttpBackend({ baseUrl, token = '', getPlayerId, fetchImpl = globalThis.fetch?.bind(globalThis), timeoutMs = 6000, ttsBaseUrl = '', ttsToken = '', ttsTimeoutMs = 15000, photoTimeoutMs = 30000 }) {
  if (!baseUrl) throw new Error('http backend: baseUrl missing (set backend.baseUrl or llm.baseUrl in config)');
  const headers = () => backendHeaders({ playerId: getPlayerId?.(), token });
  const savePath = (playerId) => `v1/saves/${encodeURIComponent(playerId)}`;

  async function call(method, path, { body, keepalive } = {}) {
    return requestJson(fetchImpl, apiUrl(baseUrl, path), { method, headers: headers(), body, timeoutMs, keepalive });
  }
  const fail = (what, res) => new BackendError(`${what}: HTTP ${res.status}`, { status: res.status, body: res.json ?? res.text });

  return {
    mode: 'live',
    async fetchRegistry() {
      const res = await call('GET', 'v1/heroines');
      if (!res.ok) throw fail('registry', res);
      const v = res.json;
      if (!v || typeof v !== 'object' || !Array.isArray(v.heroines)) throw new BackendError('registry: malformed payload', { status: res.status });
      return v;
    },
    async getSave(playerId) {
      const res = await call('GET', savePath(playerId));
      if (res.status === 404) return null;
      if (!res.ok) throw fail('getSave', res);
      if (!res.json || typeof res.json !== 'object') throw new BackendError('getSave: malformed payload', { status: res.status });
      return res.json;
    },
    async putSave(playerId, save, { keepalive = false } = {}) {
      const res = await call('PUT', savePath(playerId), { body: save, keepalive });
      if (!res.ok) throw fail('putSave', res);
      return { ok: true, updatedAt: res.json?.updatedAt ?? save.updatedAt };
    },
    /** GET {base}/v1/heroines/{id}/media -> { photos, videos }; 404/405/501 = not provided. */
    async fetchMedia(heroineId) {
      const res = await call('GET', `v1/heroines/${encodeURIComponent(heroineId)}/media`);
      if (res.status === 404 || res.status === 405 || res.status === 501) return null;
      if (!res.ok) throw fail('media', res);
      const v = res.json;
      return v && typeof v === 'object' && (Array.isArray(v.photos) || Array.isArray(v.videos)) ? v : null;
    },
    /** POST {llm.baseUrl}/v1/tts { heroineId, text } -> MP3 blob. Voice assignment is server-side. */
    async fetchVoice(heroineId, text) {
      const req = ttsRequest({ baseUrl: ttsBaseUrl || baseUrl, token: ttsToken || token, playerId: getPlayerId?.(), heroineId, text });
      const res = await requestBinary(fetchImpl, req.url, { method: req.method, headers: req.headers, body: req.body, timeoutMs: ttsTimeoutMs });
      if (!res.ok) throw new BackendError(`tts: HTTP ${res.status}`, { status: res.status });
      if (!res.blob || (res.type && !/^audio\//.test(res.type))) throw new BackendError('tts: not audio', { status: res.status });
      return { blob: res.blob, type: res.type || 'audio/mpeg' };
    },
    /**
     * POST {base}/v1/chat-photo { heroineId, hint, sceneTag } -> 200 { url, remaining }.
     * 429 { error: 'daily_cap' } and every other status come back as { ok: false, status, error }.
     */
    async fetchChatPhoto({ heroineId, hint, sceneTag = '' }) {
      const req = chatPhotoRequest({ baseUrl, token, playerId: getPlayerId?.(), heroineId, hint, sceneTag });
      const res = await requestJson(fetchImpl, req.url, { method: req.method, headers: req.headers, body: req.body, timeoutMs: photoTimeoutMs });
      const error = typeof res.json?.error === 'string' ? res.json.error : '';
      if (res.status !== 200) return { ok: false, status: res.status, error: error || `http_${res.status}` };
      const url = res.json?.url;
      if (typeof url !== 'string' || !/^https:\/\/\S+$/i.test(url)) return { ok: false, status: 200, error: 'no_url' };
      return { ok: true, status: 200, url, remaining: Number.isInteger(res.json?.remaining) ? res.json.remaining : null };
    },
    async reportAdReward(playerId, placement) {
      const res = await call('POST', `v1/wallet/${encodeURIComponent(playerId)}/ad-reward`, { body: { placement, at: Date.now() } });
      if (res.status === 404 || res.status === 405 || res.status === 501) return { ok: false, unsupported: true };
      if (!res.ok) throw fail('adReward', res);
      return { ok: true, balance: Number.isFinite(res.json?.balance) ? res.json.balance : undefined };
    },
  };
}
