/**
 * LLM facade: picks live (OpenAI-compatible + router) or mock mode from config.
 * Exposes { mode, ask(messages, meta) -> Promise<string>, router }.
 */
import { resolveLlmMode } from '../config.js';
import { createRouter } from './router.js';
import { createOpenAIProvider } from './openaiProvider.js';
import { createMockProvider } from './mockProvider.js';

export function createLLM(cfg, { fetchImpl, mockLatencyMs, onStatus, headers, onMeta } = {}) {
  const mode = resolveLlmMode(cfg);
  const provider =
    mode === 'live'
      ? createOpenAIProvider({ baseUrl: cfg.llm.baseUrl, apiKey: cfg.llm.apiKey, fetchImpl, headers, onMeta })
      : createMockProvider({ latencyMs: mockLatencyMs ?? cfg.llm.mockLatencyMs });
  const models = mode === 'live' ? cfg.llm.models : [{ id: 'mock-director', timeoutMs: 10000 }];
  const router = createRouter({
    models,
    provider,
    retriesPerModel: cfg.llm.retriesPerModel,
    retryDelayMs: cfg.llm.retryDelayMs,
    cooldownMs: cfg.llm.cooldownMs,
  });
  return {
    mode,
    router,
    async ask(messages, meta) {
      const res = await router.complete(messages, { meta });
      onStatus?.({ mode, model: res.model, attempts: res.attempts });
      return res.text;
    },
  };
}
