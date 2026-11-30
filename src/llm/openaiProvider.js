/**
 * OpenAI-compatible chat completions provider.
 * POST {baseUrl}/v1/chat/completions  — baseUrl/apiKey come from config only.
 *
 * Provider interface (shared with the mock): chat({ model, messages, signal, meta }) -> Promise<string>
 */
export class ProviderError extends Error {
  constructor(message, { status, retryable = true } = {}) {
    super(message);
    this.name = 'ProviderError';
    this.status = status;
    this.retryable = retryable;
  }
}

export function createOpenAIProvider({ baseUrl, apiKey, fetchImpl = globalThis.fetch?.bind(globalThis) }) {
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
      const headers = { 'Content-Type': 'application/json' };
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
          detail = (await res.text()).slice(0, 200);
        } catch {
          /* ignore */
        }
        // 4xx other than 408/429 are configuration problems: don't burn retries on them.
        const retryable = res.status >= 500 || res.status === 408 || res.status === 429;
        throw new ProviderError(`HTTP ${res.status} ${detail}`, { status: res.status, retryable });
      }
      const json = await res.json();
      const content = json?.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || !content.trim()) throw new ProviderError('empty completion');
      return content;
    },
  };
}
