/*
 * Runtime overrides for src/config.js, deep-merged at boot. Leave empty to run fully offline
 * (MOCK LLM + MOCK backend).
 *
 * V2.0: the gateway that serves the LLM proxy also serves the online API (player saves, heroine
 * registry). Setting llm.baseUrl is enough; backend.baseUrl / backend.token are only needed when
 * the online API lives elsewhere. Example (production, via your own gateway):
 *
 * window.__LALXS_CONFIG__ = {
 *   llm: {
 *     baseUrl: 'https://your-gateway.example.com', // POST {baseUrl}/v1/chat/completions
 *     apiKey: '',                                  // gateway token (Bearer); empty if the gateway needs none
 *     models: [
 *       { id: 'primary-model',  timeoutMs: 20000, jsonMode: true },
 *       { id: 'fallback-model', timeoutMs: 15000 },
 *     ],
 *   },
 *   backend: {
 *     // baseUrl: '',   // defaults to llm.baseUrl -> GET/PUT {baseUrl}/v1/saves/{playerId}, GET {baseUrl}/v1/heroines
 *     // token: '',     // defaults to llm.apiKey
 *     // mode: 'auto',  // 'mock' forces the offline mock backend
 *   },
 * };
 */
window.__LALXS_CONFIG__ = window.__LALXS_CONFIG__ || {};
