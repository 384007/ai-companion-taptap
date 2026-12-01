/**
 * Shared HTTP helpers for the online backend. URLs are always built from a configured base URL
 * (see config.backend / config.llm); this module contains no hosts of its own.
 */

export class BackendError extends Error {
  constructor(message, { status = 0, code = '', body = null, offline = false } = {}) {
    super(message);
    this.name = 'BackendError';
    this.status = status;
    this.code = code;
    this.body = body;
    this.offline = offline; // network failure or timeout, as opposed to an HTTP error
  }
}

/** `{base}/v1/...` with trailing slashes and a duplicated `/v1` removed from the base. */
export function apiUrl(base, path) {
  const b = String(base || '').trim().replace(/\/+$/, '').replace(/\/v1$/, '');
  const p = String(path || '').replace(/^\/+/, '');
  return `${b}/${p}`;
}

/** Standard request headers: JSON, the player id and the gateway token (when configured). */
export function backendHeaders({ playerId, token, json = true } = {}) {
  const h = {};
  if (json) h['Content-Type'] = 'application/json';
  if (playerId) h['X-Player-Id'] = playerId;
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

/**
 * fetch with a timeout. Resolves to `{ status, ok, json, text, headers }`; never throws for HTTP
 * status codes, throws BackendError(offline) for network failures and timeouts.
 */
export async function requestJson(fetchImpl, url, { method = 'GET', headers = {}, body, timeoutMs = 6000, keepalive = false } = {}) {
  if (typeof fetchImpl !== 'function') throw new BackendError('fetch unavailable', { offline: true });
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      ctrl?.abort();
      reject(new BackendError('timeout', { offline: true }));
    }, timeoutMs);
  });
  let res;
  try {
    res = await Promise.race([
      fetchImpl(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: ctrl?.signal, keepalive }),
      timeout,
    ]);
  } catch (err) {
    if (err instanceof BackendError) throw err;
    throw new BackendError(`network: ${err?.message || err}`, { offline: true });
  } finally {
    clearTimeout(timer);
  }
  let text = '';
  try {
    text = typeof res.text === 'function' ? await res.text() : '';
  } catch {
    text = '';
  }
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  } else if (typeof res.json === 'function' && typeof res.text !== 'function') {
    try {
      json = await res.json();
    } catch {
      json = null;
    }
  }
  return { status: res.status, ok: Boolean(res.ok), json, text, headers: res.headers };
}

/** Read a response header from a fetch Headers object or a plain object. */
export function headerValue(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(name);
  const k = Object.keys(headers).find((x) => x.toLowerCase() === name.toLowerCase());
  return k ? headers[k] : null;
}

/**
 * POST {base}/v1/tts request (voice messages). Same auth as chat: Bearer token + X-Player-Id.
 * Body: { heroineId, text }. Pure: returns { url, method, headers, body } (body is the JSON string).
 */
export function ttsRequest({ baseUrl, token, playerId, heroineId, text }) {
  return {
    url: apiUrl(baseUrl, 'v1/tts'),
    method: 'POST',
    headers: { ...backendHeaders({ playerId, token }), Accept: 'audio/mpeg' },
    body: JSON.stringify({ heroineId: String(heroineId), text: String(text) }),
  };
}

/**
 * fetch a binary body with a timeout. Resolves to `{ status, ok, blob, type }` (blob only on 2xx);
 * never throws for HTTP status codes, throws BackendError(offline) for network failures / timeouts.
 * `body` is sent as given (already serialized).
 */
export async function requestBinary(fetchImpl, url, { method = 'GET', headers = {}, body, timeoutMs = 15000 } = {}) {
  if (typeof fetchImpl !== 'function') throw new BackendError('fetch unavailable', { offline: true });
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      ctrl?.abort();
      reject(new BackendError('timeout', { offline: true }));
    }, timeoutMs);
  });
  try {
    const res = await Promise.race([fetchImpl(url, { method, headers, body, signal: ctrl?.signal }), timeout]);
    const type = String(headerValue(res.headers, 'Content-Type') || '').toLowerCase();
    let blob = null;
    if (res.ok && typeof res.blob === 'function') blob = await Promise.race([res.blob(), timeout]);
    return { status: res.status, ok: Boolean(res.ok), blob, type: type || blob?.type || '' };
  } catch (err) {
    if (err instanceof BackendError) throw err;
    throw new BackendError(`network: ${err?.message || err}`, { offline: true });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * POST {gateway}/v1/chat-photo request (live in-chat photos). Gateway auth (Bearer token) +
 * X-Player-Id. Body: { heroineId, hint, sceneTag } (sceneTag '' when unknown). Pure: returns
 * { url, method, headers, body } with `body` as an object (requestJson serializes it).
 */
export function chatPhotoRequest({ baseUrl, token, playerId, heroineId, hint, sceneTag = '' }) {
  return {
    url: apiUrl(baseUrl, 'v1/chat-photo'),
    method: 'POST',
    headers: backendHeaders({ playerId, token }),
    body: { heroineId: String(heroineId), hint: String(hint), sceneTag: String(sceneTag || '') },
  };
}
