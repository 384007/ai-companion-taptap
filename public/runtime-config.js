/*
 * Runtime overrides for src/config.js, deep-merged at boot. Leave empty to run in MOCK mode.
 * Example (production, via your own proxy so no secret ships to players):
 *
 * window.__LALXS_CONFIG__ = {
 *   llm: {
 *     baseUrl: 'https://your-proxy.example.com',   // POST {baseUrl}/v1/chat/completions
 *     apiKey: '',                                  // leave empty when the proxy injects the key
 *     models: [
 *       { id: 'primary-model',  timeoutMs: 20000, jsonMode: true },
 *       { id: 'fallback-model', timeoutMs: 15000 },
 *     ],
 *   },
 * };
 */
window.__LALXS_CONFIG__ = window.__LALXS_CONFIG__ || {};
