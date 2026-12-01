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
 *   }
 *
 * Errors are thrown as BackendError; `offline: true` marks network failures and timeouts.
 */
import { BackendError, apiUrl, backendHeaders, requestJson } from './http.js';

export function createHttpBackend({ baseUrl, token = '', getPlayerId, fetchImpl = globalThis.fetch?.bind(globalThis), timeoutMs = 6000 }) {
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
    async reportAdReward(playerId, placement) {
      const res = await call('POST', `v1/wallet/${encodeURIComponent(playerId)}/ad-reward`, { body: { placement, at: Date.now() } });
      if (res.status === 404 || res.status === 405 || res.status === 501) return { ok: false, unsupported: true };
      if (!res.ok) throw fail('adReward', res);
      return { ok: true, balance: Number.isFinite(res.json?.balance) ? res.json.balance : undefined };
    },
  };
}
