/**
 * OpenAI-compatible chat completions provider.
 * POST {baseUrl}/v1/chat/completions  — baseUrl/apiKey come from config only.
 *
 * Provider interface (shared with the mock): chat({ model, messages, signal, meta }) -> Promise<string>
 *
 * V2 (server-checked turns): every request carries `X-Player-Id` (via `headers()`). When the gateway
 * refuses a turn it answers with a "turns exhausted" payload, on any non-2xx status (402 recommended)
 * or even on a 200 without choices:
 *   { "error": { "code": "turns_exhausted", "message": "...", "balance": 0, "resetAt": "...", "adsLeft": 3 } }
 * (`{ "error": "turns_exhausted" }` and `{ "code": "turns_exhausted" }` are accepted too). That raises a
 * fatal ProviderError with code TURNS_EXHAUSTED: the router stops (no retries, no fallback) and the
 * engine turns it into NO_TURNS so the UI opens the refill flow. An optional `X-Turns-Remaining`
 * response header on successful replies is reported through `onMeta({ turnsRemaining })`.
 */
export class ProviderError extends Error {
  constructor(message, { status, retryable = true, code = '', fatal = false, data = null } = {}) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
    this.retryable = retryable;
    this.code = code;
    this.fatal = fatal; // stop the whole router chain: the problem is the account, not the model
    this.data = data;
  }
}

export const TURNS_EXHAUSTED = 'TURNS_EXHAUSTED';

/** Detect the server's "turns exhausted" payload. Returns { balance?, resetAt?, adsLeft?, message } or null. */
export function turnsExhaustedInfo(json) {
  if (!json || typeof json !== 'object') return null;
  const err = json.error;
  const code = String((err && typeof err === 'object' ? err.code ?? err.type : err) ?? json.code ?? '').toLowerCase();
  if (code !== 'turns_exhausted') return null;
  const src = err && typeof err === 'object' ? err : json;
  const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : undefined);
  return { balance: num(src.balance) ?? 0, resetAt: src.resetAt ?? null, adsLeft: num(src.adsLeft), message: String(src.message || '') };
}

function exhaustedError(info, status) {
  return new ProviderError('turns exhausted', { status, retryable: false, fatal: true, code: TURNS_EXHAUSTED, data: info });
}

function readHeader(headers, name) {
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(name);
  const k = Object.keys(headers).find((x) => x.toLowerCase() === name.toLowerCase());
  return k ? headers[k] : null;
}

export function createOpenAIProvider({ baseUrl, apiKey, fetchImpl = globalThis.fetch?.bind(globalThis), headers: extraHeaders, onMeta }) {
  if (!baseUrl) throw new Error('openai provider: baseUrl missing (set llm.baseUrl in config)');
  const url = `${String(baseUrl).replace(/\/+$/, '').replace(/\/v1$/, '')}/v1/chat/completions`;

  return {
    name: 'openai-compatible',
    async chat({ model, messages, signal }) {
      const body = {
        model: model.id,
        messages,
        temperature: model.temperature,
        max_tokens: model.maxTokens,
        stream: false,
      };
      if (model.jsonMode) body.response_format = { type: 'json_object' };
      const headers = { 'Content-Type': 'application/json', ...(typeof extraHeaders === 'function' ? extraHeaders() : extraHeaders || {}) };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

      let res;
      try {
        res = await fetchImpl(url, { method: 'POST', headers, body: JSON.stringify(body), signal });
      } catch (err) {
        if (err?.name === 'AbortError') throw new ProviderError('timeout', { retryable: true });
        throw new ProviderError(`network: ${err?.message || err}`);
      }
      if (!res.ok) {
        let detail = '';
        try {
          detail = typeof res.text === 'function' ? await res.text() : JSON.stringify(await res.json());
        } catch {
          /* ignore */
        }
        let parsed = null;
        try {
          parsed = JSON.parse(detail);
        } catch {
          parsed = null;
        }
        const ex = turnsExhaustedInfo(parsed);
        if (ex) throw exhaustedError(ex, res.status);
        detail = detail.slice(0, 200);
        // 4xx other than 408/429 are configuration problems: don't burn retries on them.
        const retryable = res.status >= 500 || res.status === 408 || res.status === 429;
        throw new ProviderError(`HTTP ${res.status} ${detail}`, { status: res.status, retryable });
      }
      const json = await res.json();
      const ex = turnsExhaustedInfo(json);
      if (ex && !json?.choices?.length) throw exhaustedError(ex, res.status);
      const left = readHeader(res.headers, 'X-Turns-Remaining');
      if (left !== null && left !== undefined && left !== '' && Number.isFinite(Number(left))) onMeta?.({ turnsRemaining: Number(left) });
      const content = json?.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) throw new ProviderError('empty completion');
      return content;
    },
  };
}
