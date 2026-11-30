import assert from 'node:assert/strict';
import { createWallet } from '../src/economy/wallet.js';
import { createStubAdsProvider } from '../src/economy/ads.js';
import { createDefaultSave } from '../src/core/schema.js';
import { testConfig, makeClock, makeEngine, scriptedLLM, DAY } from './helpers.mjs';

const cfg = testConfig();
const E = cfg.economy;

export default [
  ['daily grant + first-ever bonus applied once', () => {
    const now = makeClock();
    const wallet = createWallet(E, { now });
    const w = createDefaultSave().wallet;
    assert.deepEqual(wallet.refreshDaily(w), { free: E.dailyFreeTurns, bonus: E.firstEverBonusTurns });
    assert.deepEqual(wallet.refreshDaily(w), { free: 0, bonus: 0 }, 'idempotent same day');
    assert.equal(wallet.balance(w), E.dailyFreeTurns + E.firstEverBonusTurns);
    return wallet.balance(w);
  }],
  ['spend uses free turns first, then bonus; insufficient returns null', () => {
    const wallet = createWallet({ ...E, dailyFreeTurns: 2, firstEverBonusTurns: 1 }, { now: makeClock() });
    const w = createDefaultSave().wallet;
    wallet.refreshDaily(w);
    assert.deepEqual(wallet.spend(w, 1), { free: 1, bonus: 0 });
    assert.deepEqual(wallet.spend(w, 2), { free: 1, bonus: 1 });
    assert.equal(wallet.spend(w, 1), null);
    assert.equal(wallet.balance(w), 0);
    return 'ok';
  }],
  ['refund restores the exact buckets', () => {
    const wallet = createWallet(E, { now: makeClock() });
    const w = createDefaultSave().wallet;
    wallet.refreshDaily(w);
    const before = { ...w };
    const r = wallet.spend(w, 1);
    wallet.refund(w, r);
    assert.equal(w.free, before.free);
    assert.equal(w.bonus, before.bonus);
    return 'ok';
  }],
  ['free turns reset (not stack) on a new day; bonus persists', () => {
    const now = makeClock();
    const wallet = createWallet(E, { now });
    const w = createDefaultSave().wallet;
    wallet.refreshDaily(w);
    wallet.spend(w, 5);
    now.advance(DAY);
    wallet.refreshDaily(w);
    assert.equal(w.free, E.dailyFreeTurns);
    assert.equal(w.bonus, E.firstEverBonusTurns);
    return w;
  }],
  ['rewarded ad (stub provider) grants turns up to the daily cap', async () => {
    const now = makeClock();
    const wallet = createWallet(E, { now });
    const ads = createStubAdsProvider({ durationMs: 0 });
    const w = createDefaultSave().wallet;
    wallet.refreshDaily(w);
    const start = wallet.balance(w);
    for (let i = 0; i < E.adDailyCap; i++) assert.equal((await wallet.grantFromAd(w, ads)).ok, true);
    const capped = await wallet.grantFromAd(w, ads);
    assert.deepEqual(capped, { ok: false, reason: 'daily_cap', granted: 0 });
    assert.equal(wallet.balance(w), start + E.adDailyCap * E.adRewardTurns);
    now.advance(DAY);
    assert.equal(wallet.adsLeft(w), E.adDailyCap, 'cap resets next day');
    return wallet.balance(w);
  }],
  ['ad closed early grants nothing', async () => {
    const wallet = createWallet(E, { now: makeClock() });
    const w = createDefaultSave().wallet;
    wallet.refreshDaily(w);
    const r = await wallet.grantFromAd(w, createStubAdsProvider({ durationMs: 0, fail: true }));
    assert.equal(r.ok, false);
    assert.equal(w.adsToday, 0);
    return r.reason;
  }],
  ['engine: each message costs one turn; NO_TURNS when empty; LLM failure refunds', async () => {
    const llm = scriptedLLM({ turn: '{"narration":"n","dialogue":[],"affectionDelta":1}' });
    const { engine, save, wallet } = makeEngine({ llm });
    engine.ensure(save, 'su-tang');
    const b0 = wallet.balance(save.wallet);
    await engine.sendTurn(save, 'su-tang', '你好呀，今天的花真好看');
    assert.equal(wallet.balance(save.wallet), b0 - 1);
    save.wallet.free = 0;
    save.wallet.bonus = 0;
    assert.equal((await engine.sendTurn(save, 'su-tang', '还在吗')).error, 'NO_TURNS');

    const failing = makeEngine({ llm: scriptedLLM({ turn: new Error('all models failed') }) });
    failing.engine.ensure(failing.save, 'su-tang');
    const fb = failing.wallet.balance(failing.save.wallet);
    const r = await failing.engine.sendTurn(failing.save, 'su-tang', '你好');
    assert.equal(r.error, 'LLM_FAILED');
    assert.equal(failing.wallet.balance(failing.save.wallet), fb, 'refunded');
    return 'ok';
  }],
];
