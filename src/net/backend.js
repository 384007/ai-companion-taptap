/** Backend factory: live HTTP adapter when a gateway is configured, otherwise the mock adapter. */
import { resolveBackendMode, backendBaseUrl } from '../config.js';
import { createHttpBackend } from './httpBackend.js';
import { createMockBackend } from './mockBackend.js';

export function createBackend(cfg, { getPlayerId, fetchImpl, storage, mediaFor } = {}) {
  const b = cfg.backend;
  if (resolveBackendMode(cfg) === 'live') {
    const token = b.token || cfg.llm.apiKey || '';
    // voice: POST {llm.baseUrl}/v1/tts with the chat auth (llm.apiKey), falling back to the backend's
    return createHttpBackend({ baseUrl: backendBaseUrl(cfg), token, getPlayerId, fetchImpl, timeoutMs: b.timeoutMs, ttsBaseUrl: cfg.llm.baseUrl || backendBaseUrl(cfg), ttsToken: cfg.llm.apiKey || token, ttsTimeoutMs: cfg.voice?.timeoutMs, photoTimeoutMs: cfg.chatMedia?.liveTimeoutMs });
  }
  return createMockBackend({ storage, key: b.mockServerKey, latencyMs: b.mockLatencyMs, mediaFor });
}
