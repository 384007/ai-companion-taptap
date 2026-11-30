/** Live-mode economy and headers: server "turns exhausted" -> refill flow, X-Player-Id on chat, config resolution. */
import assert from 'node:assert/strict';
import { createOpenAIProvider, turnsExhaustedInfo, TURNS_EXHAUSTED } from '../src/llm/openaiProvider.js';
import { createRouter } from '../src/llm/router.js';
import { createLLM } from '../src/llm/index.js';
import { createTurnsGate } from '../src/economy/turns.js';
import { createWallet } from '../src/economy/wallet.js';
import { createStubAdsProvider } from '../src/economy/ads.js';
import { createMockBackend } from '../src/net/mockBackend.js';
import { createBackend } from '../src/net/backend.js';
import { buildConfig, resolveBackendMode, resolveTurnsAuthority, backendBaseUrl } from '../src/config.js';
import { makeEngine, makeClock, fakeFetch, testConfig } from './helpers.mjs';

const BASE = 'https://gateway.example.test';
const EXHAUSTED = { error: { code: 'turns_exhausted', message: '今日次数已用完', balance: 0, adsLeft: 2 } };
const OK = { choices: [{ message: { content: '{"narration":"n","dialogue":[{"who":"苏糖","text":"嗯"}],"affectionDelta":1,"suggestions":["好呀"]}' } }] };
const liveCfg = (over = {}) => buildConfig({ llm: { baseUrl: BASE, apiKey: 'gw-token', models: ['m1', 'm2'], retryDelayMs: 0 }, ...over });

function serverEngine(fetchImpl) {
  const cfg = liveCfg();
  const now = makeClock();
  const wallet = createWallet(cfg.economy, { now });
  const turns = createTurnsGate({ authority: 'server', wallet, cost: 1 });
  const llm = createLLM(cfg, { fetchImpl, headers: () => ({ 'X-Player-Id': 'pid-1' }), onMeta: ({ turnsRemaining }) => turns.noteServerBalance(turnsRemaining) });
  return { ...makeEngine({ cfg, llm, now, turns }), turns };
}

export default [
  ['turns-exhausted payload shapes are recognised; other errors are not', () => {
    assert.deepEqual(turnsExhaustedInfo(EXHAUSTED), { balance: 0, resetAt: null, adsLeft: 2, message: '今日次数已用完' });
    assert.equal(turnsExhaustedInfo({ error: 'turns_exhausted' }).balance, 0);
    assert.equal(turnsExhaustedInfo({ code: 'TURNS_EXHAUSTED', balance: 0 }).balance, 0);
    assert.equal(turnsExhaustedInfo({ error: { code: 'rate_limited' } }), null);
    assert.equal(turnsExhaustedInfo(null), null);
    return 'ok';
  }],
  ['provider: 402 exhausted payload -> fatal TURNS_EXHAUSTED; the router stops without falling back', async () => {
    const fetchImpl = fakeFetch(() => ({ status: 402, body: EXHAUSTED }));
    const provider = createOpenAIProvider({ baseUrl: BASE, fetchImpl });
    const router = createRouter({ models: [{ id: 'm1', timeoutMs: 100 }, { id: 'm2', timeoutMs: 100 }], provider, retriesPerModel: 2, now: makeClock() });
    await assert.rejects(router.complete([]), (e) => e.code === TURNS_EXHAUSTED && e.fatal === true && e.data.adsLeft === 2);
    assert.equal(fetchImpl.calls.length, 1, 'no retries, no fallback model');
    const ok200 = createOpenAIProvider({ baseUrl: BASE, fetchImpl: fakeFetch(() => ({ status: 200, body: EXHAUSTED })) });
    await assert.rejects(ok200.chat({ model: { id: 'm' }, messages: [] }), (e) => e.code === TURNS_EXHAUSTED);
    return fetchImpl.calls.length;
  }],
  ['live chat requests carry X-Player-Id and the gateway token; X-Turns-Remaining is reported', async () => {
    const fetchImpl = fakeFetch(() => ({ status: 200, body: OK, headers: { 'X-Turns-Remaining': '17' } }));
    const { engine, save, turns } = serverEngine(fetchImpl);
    const r = await engine.sendTurn(save, 'su-tang', '你好', { storyId: 'sugar-and-flowers' });
    assert.ok(r.ok);
    const call = fetchImpl.calls[0];
    assert.equal(call.url, `${BASE}/v1/chat/completions`);
    assert.equal(call.headers['X-Player-Id'], 'pid-1');
    assert.equal(call.headers.Authorization, 'Bearer gw-token');
    assert.equal(turns.balance(save), 17);
    assert.equal(r.balance, 17);
    assert.deepEqual(r.suggestions, ['好呀']);
    return r.balance;
  }],
  ['server mode: the client never blocks locally; "exhausted" becomes NO_TURNS (refill flow) with server info', async () => {
    let n = 0;
    const fetchImpl = fakeFetch(() => (++n === 1 ? { status: 200, body: OK } : { status: 402, body: EXHAUSTED }));
    const { engine, save, turns } = serverEngine(fetchImpl);
    engine.ensure(save, 'su-tang'); // applies today's local grant; then empty the local wallet

    save.wallet.free = 0;
    save.wallet.bonus = 0;
    const first = await engine.sendTurn(save, 'su-tang', '还有次数吗');
    assert.equal(first.ok, true, 'local wallet is not consulted in server mode');
    const second = await engine.sendTurn(save, 'su-tang', '再说一句');
    assert.deepEqual({ ok: second.ok, error: second.error, source: second.source }, { ok: false, error: 'NO_TURNS', source: 'server' });
    assert.equal(second.info.adsLeft, 2);
    assert.equal(turns.balance(save), 0);
    assert.equal(save.heroines['su-tang'].turns.length, 2, 'the refused turn is not recorded');
    return second.error;
  }],
  ['mock/local mode is unchanged: the local wallet gates turns (NO_TURNS source local)', async () => {
    const { engine, save } = makeEngine();
    engine.ensure(save, 'su-tang');
    save.wallet.free = 0;
    save.wallet.bonus = 0;
    const r = await engine.sendTurn(save, 'su-tang', '你好');
    assert.deepEqual([r.error, r.source], ['NO_TURNS', 'local']);
    assert.equal(engine.turns.authority, 'local');
    return r.source;
  }],
  ['rewarded ad in server mode: local cap + ad, then reported to the backend which credits turns', async () => {
    const cfg = testConfig();
    const now = makeClock();
    const wallet = createWallet(cfg.economy, { now });
    const save = { wallet: { free: 0, bonus: 0, lastGrantDay: '', adsDay: '', adsToday: 0, firstEverGranted: true } };
    const backend = createMockBackend();
    const gate = createTurnsGate({ authority: 'server', wallet });
    gate.noteServerBalance(0);
    const r = await gate.grantFromAd(save, createStubAdsProvider({ durationMs: 0 }), 'turns', { backend, playerId: 'pid-1' });
    assert.equal(r.ok, true);
    assert.equal(r.reported, true);
    assert.equal(backend.server.adRewards['pid-1'], 1);
    assert.equal(gate.balance(save), cfg.economy.adRewardTurns);
    assert.equal(gate.adsLeft(save), cfg.economy.adDailyCap - 1);
    const unsupported = createTurnsGate({ authority: 'server', wallet });
    const http404 = { reportAdReward: async () => ({ ok: false, unsupported: true }) };
    const r2 = await unsupported.grantFromAd(save, createStubAdsProvider({ durationMs: 0 }), 'turns', { backend: http404, playerId: 'p' });
    assert.deepEqual([r2.ok, r2.unsupported], [true, true]);
    return r.granted;
  }],
  ['config: backend mode, base URL fallback to the LLM gateway, turns authority', () => {
    assert.equal(resolveBackendMode(buildConfig()), 'mock');
    assert.equal(resolveBackendMode(buildConfig({ llm: { baseUrl: BASE } })), 'live');
    assert.equal(backendBaseUrl(buildConfig({ llm: { baseUrl: BASE } })), BASE);
    assert.equal(backendBaseUrl(buildConfig({ llm: { baseUrl: BASE }, backend: { baseUrl: 'https://api2.example.test' } })), 'https://api2.example.test');
    assert.equal(resolveBackendMode(buildConfig({ llm: { baseUrl: BASE }, backend: { mode: 'mock' } })), 'mock');
    assert.equal(resolveTurnsAuthority(buildConfig()), 'local');
    assert.equal(resolveTurnsAuthority(buildConfig({ llm: { baseUrl: BASE } })), 'local', 'LLM still mock without models');
    assert.equal(resolveTurnsAuthority(liveCfg()), 'server');
    assert.equal(resolveTurnsAuthority(liveCfg({ backend: { turnsAuthority: 'local' } })), 'local');
    assert.equal(createBackend(buildConfig()).mode, 'mock');
    const live = createBackend(liveCfg(), { getPlayerId: () => 'p', fetchImpl: fakeFetch(() => ({ status: 404 })) });
    assert.equal(live.mode, 'live');
    return 'ok';
  }],
];
