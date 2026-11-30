import assert from 'node:assert/strict';
import { createRouter, AllModelsFailedError } from '../src/llm/router.js';
import { createOpenAIProvider, ProviderError } from '../src/llm/openaiProvider.js';
import { makeClock } from './helpers.mjs';

const models = [
  { id: 'A', timeoutMs: 50 },
  { id: 'B', timeoutMs: 30 },
  { id: 'C', timeoutMs: 50 },
];

/** Provider whose behaviour per model is scripted: 'fail' | 'hang' | 'ok' | 'fatal' */
function scripted(behaviour) {
  const log = [];
  return {
    log,
    async chat({ model }) {
      log.push(model.id);
      const b = typeof behaviour[model.id] === 'function' ? behaviour[model.id]() : behaviour[model.id];
      if (b === 'fail') throw new ProviderError('HTTP 500', { status: 500 });
      if (b === 'fatal') throw new ProviderError('HTTP 401', { status: 401, retryable: false });
      if (b === 'hang') return new Promise((r) => setTimeout(() => r('late'), 120));
      return `ok-from-${model.id}`;
    },
  };
}

export default [
  ['falls back in configured order with per-model retries', async () => {
    const p = scripted({ A: 'fail', B: 'hang', C: 'ok' });
    const r = createRouter({ models, provider: p, retriesPerModel: 1, cooldownMs: 1000, now: makeClock() });
    const res = await r.complete([]);
    assert.equal(res.text, 'ok-from-C');
    assert.deepEqual(p.log, ['A', 'A', 'B', 'B', 'C']);
    assert.deepEqual(res.attempts.map((a) => a.model), ['A', 'A', 'B', 'B', 'C']);
    assert.match(res.attempts[2].error, /timeout/);
    return p.log;
  }],
  ['failed models cool down and are skipped, then return after cooldown', async () => {
    const now = makeClock();
    const p = scripted({ A: 'fail', B: 'fail', C: 'ok' });
    const r = createRouter({ models, provider: p, retriesPerModel: 0, cooldownMs: 1000, now });
    await r.complete([]);
    p.log.length = 0;
    const second = await r.complete([]);
    assert.deepEqual(p.log, ['C'], 'A and B are cooling down');
    assert.deepEqual(second.attempts.filter((a) => a.skipped).map((a) => a.model), ['A', 'B']);
    now.advance(1001);
    p.log.length = 0;
    await r.complete([]);
    assert.deepEqual(p.log, ['A', 'B', 'C'], 'cooldown expired');
    return 'ok';
  }],
  ['non-retryable errors skip remaining retries for that model', async () => {
    const p = scripted({ A: 'fatal', B: 'ok', C: 'ok' });
    const r = createRouter({ models, provider: p, retriesPerModel: 3, now: makeClock() });
    const res = await r.complete([]);
    assert.deepEqual(p.log, ['A', 'B']);
    assert.equal(res.model, 'B');
    return p.log;
  }],
  ['primary success resets nothing and is used first', async () => {
    const p = scripted({ A: 'ok', B: 'ok', C: 'ok' });
    const r = createRouter({ models, provider: p, now: makeClock() });
    const res = await r.complete([]);
    assert.equal(res.model, 'A');
    assert.equal(r.lastModel, 'A');
    return res.model;
  }],
  ['all models failing throws AllModelsFailedError with every attempt', async () => {
    const p = scripted({ A: 'fail', B: 'fail', C: 'fail' });
    const r = createRouter({ models, provider: p, retriesPerModel: 1, now: makeClock() });
    await assert.rejects(r.complete([]), (e) => e instanceof AllModelsFailedError && e.attempts.length === 6);
    return 'rejected';
  }],
  ['when every model is cooling down, the soonest-to-recover model is still tried', async () => {
    const now = makeClock();
    let aCalls = 0;
    const p = scripted({ A: () => (++aCalls > 1 ? 'ok' : 'fail'), B: 'fail', C: 'fail' });
    const r = createRouter({ models, provider: p, retriesPerModel: 0, cooldownMs: 1000, now });
    await assert.rejects(r.complete([]));
    p.log.length = 0;
    const res = await r.complete([]);
    assert.deepEqual(p.log, ['A']);
    assert.equal(res.text, 'ok-from-A');
    return p.log;
  }],
  ['openai provider posts to {baseUrl}/v1/chat/completions with bearer key from config', async () => {
    let seen;
    const fetchImpl = async (url, init) => {
      seen = { url, init };
      return { ok: true, json: async () => ({ choices: [{ message: { content: '{"narration":"hi"}' } }] }) };
    };
    const p = createOpenAIProvider({ baseUrl: 'https://api.example.test/', apiKey: 'k-123', fetchImpl });
    const out = await p.chat({ model: { id: 'm1', temperature: 0.5, maxTokens: 100, jsonMode: true }, messages: [{ role: 'user', content: 'x' }] });
    assert.equal(seen.url, 'https://api.example.test/v1/chat/completions');
    assert.equal(seen.init.headers.Authorization, 'Bearer k-123');
    const body = JSON.parse(seen.init.body);
    assert.equal(body.model, 'm1');
    assert.deepEqual(body.response_format, { type: 'json_object' });
    assert.equal(out, '{"narration":"hi"}');
    return seen.url;
  }],
  ['openai provider marks 4xx as non-retryable and 5xx/429 as retryable', async () => {
    const mk = (status) => createOpenAIProvider({ baseUrl: 'https://x.test', fetchImpl: async () => ({ ok: false, status, text: async () => 'err' }) });
    const m = { id: 'm' };
    await assert.rejects(mk(401).chat({ model: m, messages: [] }), (e) => e.retryable === false);
    await assert.rejects(mk(429).chat({ model: m, messages: [] }), (e) => e.retryable === true);
    await assert.rejects(mk(503).chat({ model: m, messages: [] }), (e) => e.retryable === true);
    return 'ok';
  }],
];
