/** Backend factory: live HTTP adapter when a gateway is configured, otherwise the mock adapter. */
import { resolveBackendMode, backendBaseUrl } from '../config.js';
import { createHttpBackend } from './httpBackend.js';
import { createMockBackend } from './mockBackend.js';

export function createBackend(cfg, { getPlayerId, fetchImpl, storage, mediaFor } = {}) {
  const b = cfg.backend;
  if (resolveBackendMode(cfg) === 'live') {
    return createHttpBackend({ baseUrl: backendBaseUrl(cfg), token: b.token || cfg.llm.apiKey || '', getPlayerId, fetchImpl, timeoutMs: b.timeoutMs });
  }
  return createMockBackend({ storage, key: b.mockServerKey, latencyMs: b.mockLatencyMs, mediaFor });
}
