/**
 * Supplement 6 — multi-heroine romance: social graph + one-hop gossip, the cross-line ledger and
 * its v4 -> v5 migration, awareness filtering, the jealousy engine (clamps, decay, tiers, engine
 * priority), encounters and their per-pair cooldown, the per-turn prompt slice, and the full mock
 * path through the story engine.
 */
import assert from 'node:assert/strict';
import { SOCIAL_CIRCLE } from '../src/data/social.js';
import { createSocialGraph, validateSocialPack, pairKey } from '../src/story/socialGraph.js';
import { applyJealousy, perceptionDelta, clampLlmDelta, detectSoothe, decayJealousy, tierIndex, defaultArmed } from '../src/story/jealousy.js';
import { ensureSocialState, ledgerEntry, renderSocialSlice } from '../src/story/social.js';
import { parseStoryResponse, toMentions, toJealousyDelta } from '../src/story/parser.js';
import { SAVE_VERSION, MIGRATIONS, createDefaultSave } from '../src/core/schema.js';
import { migrate, createSaveSystem, createMemoryStorage } from '../src/core/save.js';
import { createMockBackend } from '../src/net/mockBackend.js';
import { createCloudSync } from '../src/net/cloudSync.js';
import { HEROINES } from '../src/data/heroines/index.js';
import { STORIES } from '../src/data/stories/index.js';
import { createRegistry } from '../src/story/registry.js';
import { daysBetween } from '../src/core/util.js';
import { GUARDRAILS } from '../src/compliance/guardrails.js';
import { makeEngine, makeSocial, scriptedLLM, testConfig, makeClock, makeTimers, DAY } from './helpers.mjs';

const cfg = testConfig({ surprise: { chance: 0, cooldownTurns: 6 } });
const scfg = cfg.social;
const T = scfg.tiers;
const IDS = new Set(HEROINES.map((h) => h.id));
const STORY_OF = Object.fromEntries(STORIES.map((s) => [s.heroineId, s.id]));
const O = (hid) => ({ storyId: STORY_OF[hid] });

/** Put a heroine's line at an affection value (as if played) and write her snapshot. */
function setLine(engine, social, save, hid, affection, milestone = null) {
  engine.enter(save, hid, O(hid));
  const hs = save.stories[STORY_OF[hid]];
  hs.affection = affection;
  social.snapshot(save, hid, hs, milestone);
  return hs;
}
async function clearPending(engine, save, hid) {
  for (let p = engine.pendingChoice(save, hid, O(hid)); p; p = engine.pendingChoice(save, hid, O(hid))) await engine.choose(save, hid, p.options[0].id, O(hid));
}
const NO_DIGITS = /[0-9０-９]/;

export default [
  // ---------- graph ----------
  ['graph: the shipped circle is valid; edges are undirected with a note; lookup by pair and neighbours', () => {
    assert.deepEqual(validateSocialPack(SOCIAL_CIRCLE, { knownIds: IDS }), []);
    const g = createSocialGraph({ packs: [SOCIAL_CIRCLE] });
    assert.equal(g.size, 10);
    assert.equal(g.edge('gu-wanqing', 'lu-mingzhu'), g.edge('lu-mingzhu', 'gu-wanqing'), 'undirected');
    assert.match(g.edge('lu-mingzhu', 'gu-wanqing').note, /商务酒会/);
    assert.deepEqual(g.neighbors('gu-wanqing').sort(), ['cheng-mo', 'lin-xiaoman', 'lu-mingzhu']);
    assert.deepEqual(g.neighbors('su-tang').sort(), ['bai-yu', 'lin-xiaoman']);
    assert.equal(g.connected('gu-wanqing', 'jiang-shuying'), false);
    assert.equal(g.label('lu-mingzhu'), '投行的人');
    for (const id of IDS) assert.ok(g.neighbors(id).length >= 1, `${id} is in the circle`);
    return g.edges().map((e) => pairKey(e.a, e.b));
  }],
  ['graph: one-hop gossip through a mutual friend; two hops and beyond reach nobody', () => {
    const g = createSocialGraph({ packs: [SOCIAL_CIRCLE] });
    const direct = g.reach('gu-wanqing', 'lu-mingzhu');
    assert.equal(direct.channel, 'direct');
    assert.equal(direct.closeness, 0.7);
    const gossip = g.reach('gu-wanqing', 'gao-zijin');
    assert.equal(gossip.channel, 'gossip');
    assert.equal(gossip.via, 'lu-mingzhu');
    assert.equal(Math.round(gossip.closeness * 100), 42, 'closeness multiplies along the path');
    assert.equal(g.reach('su-tang', 'lin-xiaoman').channel, 'direct', 'a direct edge wins over the bai-yu path');
    assert.deepEqual(g.mutualFriends('su-tang', 'lin-xiaoman').map((m) => m.via), ['bai-yu']);
    assert.equal(g.reach('gu-wanqing', 'jiang-shuying'), null, 'gu -> cheng -> shen -> jiang is three hops');
    assert.equal(g.reach('gu-wanqing', 'gu-wanqing'), null);
    const hop = g.oneHop('gu-wanqing');
    assert.deepEqual([...hop.keys()].sort(), ['bai-yu', 'cheng-mo', 'fang-yiyuan', 'gao-zijin', 'lin-xiaoman', 'lu-mingzhu', 'shen-zhiyao', 'su-tang']);
    assert.ok(!hop.has('jiang-shuying'));
    return [...hop.entries()].map(([k, v]) => `${k}:${v.channel}`).sort();
  }],
  ['graph: a new heroine joins by data only (heroine.social or another pack); bad edges are reported and skipped', () => {
    const newcomer = { id: 'qiao-an', name: '乔安', social: { label: '调酒师', links: [{ with: 'cheng-mo', note: '程默酒店顶楼酒吧的调酒师', closeness: 0.8 }] } };
    const g = createSocialGraph({ packs: [SOCIAL_CIRCLE], heroines: [...HEROINES, newcomer] });
    assert.equal(g.size, 11);
    assert.equal(g.reach('qiao-an', 'cheng-mo').channel, 'direct');
    assert.equal(g.reach('qiao-an', 'gu-wanqing').channel, 'gossip');
    assert.equal(g.label('qiao-an'), '调酒师');
    const bad = { edges: [{ a: 'x', b: 'x', note: 'self' }, { a: 'gu-wanqing', b: 'nobody', note: 'n' }, { a: 'gu-wanqing', b: 'lu-mingzhu' }, { a: 'gu-wanqing', b: 'lu-mingzhu', note: 'dup', closeness: 3 }] };
    const errs = validateSocialPack(bad, { knownIds: IDS });
    assert.ok(errs.some((e) => /self edge/.test(e)) && errs.some((e) => /unknown heroine/.test(e)) && errs.some((e) => /needs a note/.test(e)) && errs.some((e) => /duplicate/.test(e)) && errs.some((e) => /closeness/.test(e)));
    const g2 = createSocialGraph({ packs: [bad] });
    assert.equal(g2.edge('x', 'x'), null);
    assert.equal(g2.edge('gu-wanqing', 'lu-mingzhu').closeness, 1, 'clamped; the noteless edge was skipped');
    // the system follows the registry: a remote heroine with a social block joins without code changes
    const registry = createRegistry({ heroines: [...HEROINES, { ...HEROINES[0], id: 'qiao-an', no: 99, name: '乔安', social: newcomer.social }], stories: STORIES, stageCount: 5 });
    const social = makeSocial({ cfg, registry });
    assert.ok(social.graph.connected('qiao-an', 'cheng-mo'));
    return errs.length;
  }],

  // ---------- ledger + migration ----------
  ['save v5: fresh saves carry the social ledger; v4 saves migrate with snapshots seeded from their threads (no milestones)', () => {
    assert.equal(SAVE_VERSION, 5);
    assert.deepEqual(createDefaultSave(0).social, { version: 1, heroines: {}, encounters: {} });
    const v4 = { ...createDefaultSave(0), version: 4 };
    delete v4.social;
    v4.heroines = { 'su-tang': { heroineId: 'su-tang', affection: 25, stats: { createdAt: 7 } } };
    v4.stories = { 'sugar-and-flowers': { heroineId: 'su-tang', storyId: 'sugar-and-flowers', affection: 47 }, 'five-minute-sunset': { heroineId: 'lu-mingzhu', affection: 81 } };
    const { data, steps } = migrate(v4, SAVE_VERSION, MIGRATIONS);
    assert.deepEqual(steps, ['v4->v5']);
    assert.equal(data.social.heroines['su-tang'].affection, 47, 'best thread wins');
    assert.equal(data.social.heroines['su-tang'].stage, 2);
    assert.equal(data.social.heroines['lu-mingzhu'].stage, 4);
    for (const e of Object.values(data.social.heroines)) {
      assert.equal(e.milestone, null, 'no retroactive milestones');
      assert.equal(e.jealousy, 0);
      assert.deepEqual(e.armed, defaultArmed());
    }
    assert.deepEqual(data.stories, v4.stories, 'threads untouched');
    // partial / missing ledgers are repaired in place
    const s = { social: { heroines: { 'bai-yu': { jealousy: 40 } } } };
    ensureSocialState(s);
    const e = ledgerEntry(s.social, 'bai-yu');
    assert.equal(e.jealousy, 40);
    assert.deepEqual(e.seen, {});
    assert.deepEqual(s.social.encounters, {});
    return data.social;
  }],
  ['save v5: the ledger rides the existing cloud sync; a v4 cloud save is migrated on download', async () => {
    const backend = createMockBackend();
    const storage = createMemoryStorage();
    const saves = createSaveSystem({ storage, key: 's', version: SAVE_VERSION, migrations: MIGRATIONS, createDefault: () => createDefaultSave(0), now: () => 1 });
    const timers = makeTimers();
    const sync = createCloudSync({ backend, getPlayerId: () => 'p1', saves, version: SAVE_VERSION, debounceMs: 10, timers });
    const v4 = { ...createDefaultSave(0), version: 4, updatedAt: 900, stories: { 'sugar-and-flowers': { heroineId: 'su-tang', affection: 66 } } };
    delete v4.social;
    await backend.putSave('p1', v4);
    const local = createDefaultSave(0);
    const r = await sync.boot(local);
    assert.equal(r.source, 'cloud');
    assert.equal(r.save.version, 5);
    assert.equal(r.save.social.heroines['su-tang'].stage, 3);
    r.save.social.heroines['su-tang'].jealousy = 33;
    r.save.updatedAt = 1000;
    sync.schedule(r.save);
    timers.runAll();
    await sync.flush(r.save);
    assert.equal((await backend.getSave('p1')).social.heroines['su-tang'].jealousy, 33, 'uploaded with the save');
    return r.reason;
  }],
  ['ledger: a line writes its own snapshot when it saves; another line reads the global snapshot when it opens', async () => {
    const now = makeClock();
    const { engine, save, social } = makeEngine({ cfg, now, social: true });
    setLine(engine, social, save, 'lin-xiaoman', 30);
    engine.enter(save, 'su-tang', O('su-tang'));
    const hs = save.stories[STORY_OF['su-tang']];
    hs.affection = 39;
    let r;
    for (let i = 0; i < 8 && !r?.stage?.first; i++) {
      await clearPending(engine, save, 'su-tang');
      r = await engine.sendTurn(save, 'su-tang', '这束花真好看，我很喜欢', O('su-tang'));
    }
    assert.ok(r.stage.first, 'su-tang reached a new stage');
    const snap = save.social.heroines['su-tang'];
    assert.equal(snap.affection, hs.affection);
    assert.equal(snap.stage, r.stage.index);
    assert.equal(snap.milestone.at, now());
    assert.ok(snap.milestone.name.length > 0);
    await clearPending(engine, save, 'su-tang');
    const before = save.social.heroines['lin-xiaoman'].jealousy;
    engine.enter(save, 'lin-xiaoman', O('lin-xiaoman'));
    const lin = save.social.heroines['lin-xiaoman'];
    assert.ok(lin.jealousy > before, 'perceived on open');
    assert.equal(lin.seen['su-tang'], snap.milestone.at);
    assert.equal(lin.lastTrigger.from, 'su-tang');
    assert.ok(!NO_DIGITS.test(lin.lastTrigger.text), 'vague, no numbers');
    const j = lin.jealousy;
    engine.enter(save, 'lin-xiaoman', O('lin-xiaoman'));
    assert.equal(save.social.heroines['lin-xiaoman'].jealousy, j, 'a milestone is perceived once');
    return { j, text: lin.lastTrigger.text };
  }],

  // ---------- awareness ----------
  ['awareness: direct edge, one-hop gossip, a mention or an encounter — nothing else; perception text stays vague', () => {
    const now = makeClock();
    const { engine, save, social } = makeEngine({ cfg, now, social: true });
    const st = ensureSocialState(save);
    for (const [id, aff] of [['gu-wanqing', 30], ['lu-mingzhu', 66], ['gao-zijin', 45], ['jiang-shuying', 70]]) setLine(engine, social, save, id, aff, { name: 'x', weight: 0.5 });
    assert.equal(social.awareness(st, 'gu-wanqing', 'lu-mingzhu').channel, 'direct');
    assert.equal(social.awareness(st, 'gu-wanqing', 'gao-zijin').channel, 'gossip');
    assert.equal(social.awareness(st, 'gu-wanqing', 'jiang-shuying'), null, 'unconnected and never mentioned');
    assert.equal(social.aboutText(st, 'gu-wanqing', 'lu-mingzhu', 'direct'), '听说你最近和陆明珠走得很近');
    assert.equal(social.aboutText(st, 'gu-wanqing', 'gao-zijin', 'gossip'), '听说你最近和一位高尔夫教练走得挺近', 'gossip names her trade, not her');
    const p = social.perceive(st, 'gu-wanqing');
    assert.deepEqual(Object.keys(ledgerEntry(st, 'gu-wanqing').seen).sort(), ['gao-zijin', 'lu-mingzhu'], 'jiang-shuying not perceived');
    assert.ok(p.delta >= 2 * scfg.perception.min);
    // a mention makes her aware (and only of that woman)
    ledgerEntry(st, 'gu-wanqing').known['jiang-shuying'] = { via: 'mention', at: now() };
    assert.equal(social.awareness(st, 'gu-wanqing', 'jiang-shuying').channel, 'mention');
    // an encounter makes both aware of each other
    ledgerEntry(st, 'shen-zhiyao').known['bai-yu'] = { via: 'encounter', at: now() };
    assert.equal(social.awareness(st, 'shen-zhiyao', 'bai-yu').channel, 'encounter');
    // below 熟悉 she only takes note
    const st2 = ensureSocialState({});
    Object.assign(ledgerEntry(st2, 'lu-mingzhu'), { stage: 3, milestone: { name: 'm', weight: 1, at: 5 } });
    Object.assign(ledgerEntry(st2, 'gu-wanqing'), { stage: 0 });
    assert.equal(social.perceive(st2, 'gu-wanqing').delta, 0);
    assert.equal(ledgerEntry(st2, 'gu-wanqing').seen['lu-mingzhu'], 5);
    return p.delta;
  }],
  ['awareness: the reply `mention` field is validated (known heroine names / ids only, never herself); engine detects full names', async () => {
    assert.deepEqual(toMentions('陆明珠'), ['陆明珠']);
    assert.deepEqual(toMentions(['陆明珠', '陆明珠', { name: '苏糖' }, 42, '', 'x'.repeat(21)]), ['陆明珠', '苏糖']);
    assert.deepEqual(toMentions(null), []);
    const P = (extra) => parseStoryResponse(JSON.stringify({ narration: 'n', dialogue: [{ who: '顾晚晴', text: '嗯' }], ...extra }));
    assert.deepEqual(P({ mention: '明珠' }).mention, ['明珠']);
    assert.equal(P({}).jealousyDelta, null);
    assert.equal(P({ jealousyDelta: '+7' }).jealousyDelta, 7);
    assert.equal(toJealousyDelta('a lot'), null);
    const social = makeSocial({ cfg });
    assert.deepEqual(social.resolveMentions(['明珠', '陆明珠', 'lu-mingzhu', '顾晚晴', '不认识的人', '羽'], 'gu-wanqing'), ['lu-mingzhu'], 'given names of 3-char names; self and unknown ignored');
    const llm = scriptedLLM({ turn: JSON.stringify({ narration: 'n', dialogue: [{ who: '顾晚晴', text: '哦？' }], affectionDelta: 0, mention: ['江疏映', '顾晚晴', '路人甲'] }), summary: '{}', seed: '{}' });
    const { engine, save } = makeEngine({ cfg, llm, social: true });
    engine.enter(save, 'gu-wanqing', O('gu-wanqing'));
    const r = await engine.sendTurn(save, 'gu-wanqing', '我昨天和白羽去看了展', O('gu-wanqing'));
    assert.deepEqual(r.debug.social.mentioned.sort(), ['bai-yu', 'jiang-shuying']);
    assert.deepEqual(Object.keys(save.social.heroines['gu-wanqing'].known).sort(), ['bai-yu', 'jiang-shuying']);
    return r.debug.social.mentioned;
  }],

  // ---------- jealousy ----------
  ['jealousy: perception 15-30 by closeness × weight; the reply delta is clamped to ±10; malformed is 0; value stays in 0..100', () => {
    assert.equal(perceptionDelta({ closeness: 0, weight: 1 }, scfg), 15);
    assert.equal(perceptionDelta({ closeness: 1, weight: 1 }, scfg), 30);
    assert.equal(perceptionDelta({ closeness: 0.7, weight: 0.5 }, scfg), 20);
    assert.equal(perceptionDelta({ closeness: 9, weight: 9 }, scfg), 30);
    assert.equal(clampLlmDelta(50), 10);
    assert.equal(clampLlmDelta(-50), -10);
    assert.equal(clampLlmDelta('6'), 6);
    assert.equal(clampLlmDelta('lots'), 0);
    assert.equal(clampLlmDelta(undefined), 0);
    assert.equal(clampLlmDelta(3.6), 4);
    const e = { jealousy: 10, armed: defaultArmed() };
    assert.equal(applyJealousy(e, -40, T).after, 0);
    const e2 = { jealousy: 0, armed: { probe: false, scene: false, confront: false } };
    assert.equal(applyJealousy(e2, 500, T).after, 100);
    assert.equal(detectSoothe('别吃醋啦，我只喜欢你', scfg), 'commitment', 'the strongest kind wins');
    assert.equal(detectSoothe('周末就我们两个去吧', scfg), 'exclusive');
    assert.equal(detectSoothe('你最重要', scfg), 'soothe');
    assert.equal(detectSoothe('今天天气不错', scfg), null);
    return [scfg.soothe.soothe, scfg.soothe.exclusive, scfg.soothe.commitment];
  }],
  ['jealousy tiers: each fires once per crossing, falls back to its floor, re-arms below it; a jump fires only the highest', () => {
    const e = { jealousy: 0, armed: defaultArmed() };
    const log = [];
    const step = (d) => {
      const r = applyJealousy(e, d, T);
      log.push(`${r.after}${r.fired ? `:${r.fired}` : ''}`);
      return r;
    };
    assert.equal(step(35).fired, 'probe');
    assert.equal(e.jealousy, 30, 'falls back to the probe floor');
    assert.equal(step(20).fired, null, 'still above 30: no second probe');
    assert.equal(step(-35).fired, null);
    assert.equal(e.armed.probe, true, 're-armed below 30');
    assert.equal(step(20).fired, 'probe', 'fires again on the next crossing');
    assert.equal(step(45).fired, 'scene');
    assert.equal(e.jealousy, 60);
    assert.equal(step(30).fired, 'confront');
    assert.equal(e.jealousy, 85);
    assert.equal(step(10).fired, null);
    const j = { jealousy: 0, armed: defaultArmed() };
    const r = applyJealousy(j, 70, T);
    assert.equal(r.fired, 'scene', '0 -> 70 plays the scene, not the probe');
    assert.equal(applyJealousy(j, -5, T).fired, null, 'probe was disarmed with it');
    assert.deepEqual([tierIndex(0, T), tierIndex(30, T), tierIndex(59, T), tierIndex(60, T), tierIndex(85, T)], [0, 1, 1, 2, 3]);
    return log;
  }],
  ['jealousy decay: natural decay per game day (local calendar day), never below 0, never fires', () => {
    assert.equal(daysBetween('2026-11-30', '2026-12-03'), 3);
    assert.equal(daysBetween('', '2026-12-03'), 0);
    const e = { jealousy: 50, armed: { probe: false, scene: true, confront: true }, lastDay: '2026-11-30' };
    assert.equal(decayJealousy(e, '2026-11-30', scfg), 0, 'same day');
    assert.equal(decayJealousy(e, '2026-12-02', scfg), -2 * scfg.decayPerDay);
    assert.equal(e.jealousy, 50 - 2 * scfg.decayPerDay);
    assert.equal(e.lastDay, '2026-12-02');
    decayJealousy(e, '2026-12-30', scfg);
    assert.equal(e.jealousy, 0);
    assert.equal(e.armed.probe, true, 'tiers re-arm as she cools down');
    return e.jealousy;
  }],
  ['jealousy in a turn: engine events (soothing, perception) take priority over the reply jealousyDelta, which is clamped otherwise', async () => {
    let delta = 50;
    const llm = scriptedLLM({ turn: () => JSON.stringify({ narration: 'n', dialogue: [{ who: '林小满', text: '哼。' }], affectionDelta: 0, jealousyDelta: delta }), summary: '{}', seed: '{}' });
    const { engine, save, social } = makeEngine({ cfg, llm, social: true });
    setLine(engine, social, save, 'lin-xiaoman', 30);
    const me = save.social.heroines['lin-xiaoman'];
    me.jealousy = 20;
    let r = await engine.sendTurn(save, 'lin-xiaoman', '你今天好看', O('lin-xiaoman'));
    assert.deepEqual([r.debug.social.jealousy.delta, r.debug.social.jealousy.source], [10, 'llm'], '+50 clamped to +10');
    assert.equal(me.jealousy, 30, '20 + 10 crosses 30: the probe fires at its floor');
    assert.equal(me.probe !== null, true, 'the next reply is told to probe');
    delta = 9;
    r = await engine.sendTurn(save, 'lin-xiaoman', '别吃醋啦，你最重要', O('lin-xiaoman'));
    assert.deepEqual([r.debug.social.jealousy.source, r.debug.social.jealousy.delta], ['engine', -scfg.soothe.soothe], 'soothing wins; the +9 is ignored');
    delta = -50;
    me.jealousy = 25;
    r = await engine.sendTurn(save, 'lin-xiaoman', '我们去吃点东西吧', O('lin-xiaoman'));
    assert.equal(r.debug.social.jealousy.delta, -10);
    // before 熟悉 the reply cannot make her jealous
    setLine(engine, social, save, 'su-tang', 5);
    delta = 10;
    r = await engine.sendTurn(save, 'su-tang', '你好', O('su-tang'));
    assert.equal(save.social.heroines['su-tang'].jealousy, 0);
    return me.jealousy;
  }],
  ['jealousy scene (≥60): blocking choice; handled well lowers jealousy and can raise affection, badly costs 5-10 and a short cold spell', async () => {
    const now = makeClock();
    const { engine, save, social } = makeEngine({ cfg, now, social: true });
    setLine(engine, social, save, 'su-tang', 70, { name: '关系进入「暧昧」', weight: 0.75 });
    const hs = setLine(engine, social, save, 'lin-xiaoman', 45);
    await clearPending(engine, save, 'lin-xiaoman');
    save.social.heroines['lin-xiaoman'].jealousy = 50;
    const e = engine.enter(save, 'lin-xiaoman', O('lin-xiaoman'));
    assert.equal(e.social.kind, 'scene');
    assert.equal(e.social.withName, '苏糖');
    assert.equal(e.pending.source, 'social');
    assert.equal(e.pending.blocking, true);
    assert.ok(e.social.beats.some((b) => b.text?.includes('听说你最近和苏糖走得很近')));
    assert.equal(save.social.heroines['lin-xiaoman'].jealousy, T.scene);
    const blocked = await engine.sendTurn(save, 'lin-xiaoman', '在想什么', O('lin-xiaoman'));
    assert.equal(blocked.error, 'CHOICE_PENDING');
    const before = hs.affection;
    const bad = await engine.choose(save, 'lin-xiaoman', 'dodge', O('lin-xiaoman'));
    assert.ok(bad.affection.delta <= -5 && bad.affection.delta >= -10, `bad: ${bad.affection.delta}`);
    assert.equal(bad.cold.state, 'started');
    assert.equal(hs.affection, before + bad.affection.delta);
    // the same scene, handled well, on a fresh save
    const w = makeEngine({ cfg, now, social: true });
    setLine(w.engine, w.social, w.save, 'su-tang', 70, { name: 'm', weight: 0.75 });
    const hs2 = setLine(w.engine, w.social, w.save, 'lin-xiaoman', 45);
    await clearPending(w.engine, w.save, 'lin-xiaoman');
    w.save.social.heroines['lin-xiaoman'].jealousy = 50;
    w.engine.enter(w.save, 'lin-xiaoman', O('lin-xiaoman'));
    hs2.daily.gained = 0;
    const good = await w.engine.choose(w.save, 'lin-xiaoman', 'commit', O('lin-xiaoman'));
    assert.ok(good.affection.delta > 0);
    assert.equal(w.save.social.heroines['lin-xiaoman'].jealousy, T.scene - scfg.soothe.commitment);
    assert.ok(hs2.keyFlags.some((f) => f.includes('只约她')), 'she remembers the promise');
    return [bad.affection.delta, good.affection.delta];
  }],

  // ---------- encounters ----------
  ['encounter: needs two connected heroines at stage ≥2 and one at jealousy ≥60; per-pair cooldown in game days', () => {
    const now = makeClock();
    const { engine, save, social } = makeEngine({ cfg, now, social: true });
    setLine(engine, social, save, 'su-tang', 45);
    setLine(engine, social, save, 'lin-xiaoman', 45);
    setLine(engine, social, save, 'jiang-shuying', 70);
    const st = save.social;
    assert.deepEqual(social.encounterCandidates(save, 'lin-xiaoman'), [], 'nobody jealous enough');
    st.heroines['su-tang'].jealousy = 60;
    assert.deepEqual(social.encounterCandidates(save, 'lin-xiaoman').map((c) => c.b), ['su-tang'], 'her jealousy counts too');
    assert.deepEqual(social.encounterCandidates(save, 'jiang-shuying'), [], 'jiang and su are not connected');
    st.heroines['lin-xiaoman'].stage = 1;
    assert.deepEqual(social.encounterCandidates(save, 'lin-xiaoman'), [], 'below stage 2');
    st.heroines['lin-xiaoman'].stage = 2;
    st.encounters[pairKey('su-tang', 'lin-xiaoman')] = { day: '2026-11-30', at: now(), count: 1 };
    assert.equal(social.encounterReady(save, 'lin-xiaoman', 'su-tang'), false, 'same day');
    now.advance(2 * DAY);
    assert.equal(social.encounterReady(save, 'su-tang', 'lin-xiaoman'), false, `day 2 < ${scfg.encounter.cooldownDays}`);
    now.advance(DAY);
    assert.equal(social.encounterReady(save, 'su-tang', 'lin-xiaoman'), true);
    assert.equal(social.encounterReady(save, 'lin-xiaoman', 'bai-yu'), true, 'cooldown is per pair');
    return scfg.encounter.cooldownDays;
  }],
  ['encounter: three-way scene with 坦诚 / 圆场 / 偏向一方; effects reach both heroines, the other one when her line opens', async () => {
    const now = makeClock();
    const { engine, save, social } = makeEngine({ cfg, now, social: true });
    const su = setLine(engine, social, save, 'su-tang', 50);
    await clearPending(engine, save, 'su-tang');
    const lin = setLine(engine, social, save, 'lin-xiaoman', 45, { name: 'm', weight: 0.5 });
    await clearPending(engine, save, 'lin-xiaoman');
    save.social.heroines['su-tang'].seen['lin-xiaoman'] = save.social.heroines['lin-xiaoman'].milestone.at;
    save.social.heroines['lin-xiaoman'].jealousy = 84;
    save.social.heroines['lin-xiaoman'].armed = { probe: false, scene: false, confront: true };
    // a fresh su-tang milestone, perceived when the player mentions her, pushes 84 past 85
    social.snapshot(save, 'su-tang', su, { name: '关系进入「心动」', weight: 0.5 });
    const r = await engine.sendTurn(save, 'lin-xiaoman', '我今天去了苏糖的店', O('lin-xiaoman'));
    assert.equal(r.debug.social.jealousy.fired, 'confront');
    assert.equal(r.social.kind, 'encounter', '≥85 with a connected rival at stage ≥2 -> encounter');
    assert.equal(r.pending.options.length, 4);
    assert.deepEqual(r.pending.options.map((o) => o.label.split('：')[0]), ['坦诚', '圆场', '偏向林小满', '偏向苏糖']);
    assert.ok(r.social.beats.some((b) => b.who === '苏糖') && r.social.beats.some((b) => b.who === '@heroine'), 'both speak in one scene');
    assert.ok(save.social.encounters[pairKey('lin-xiaoman', 'su-tang')], 'cooldown recorded');
    assert.equal(social.encounterReady(save, 'lin-xiaoman', 'su-tang'), false);
    lin.daily.gained = 0;
    const jLin = save.social.heroines['lin-xiaoman'].jealousy;
    const jSu = save.social.heroines['su-tang'].jealousy;
    const c = await engine.choose(save, 'lin-xiaoman', 'favor-self', O('lin-xiaoman'));
    assert.equal(c.affection.delta, 3);
    assert.equal(save.social.heroines['lin-xiaoman'].jealousy, jLin - 20);
    assert.equal(save.social.heroines['su-tang'].jealousy, jSu + 15);
    assert.deepEqual(save.social.heroines['su-tang'].carry, { affection: -5, cold: true, from: 'lin-xiaoman' });
    // su-tang's line opens: the carry-over lands on her thread (short, recoverable coldness)
    const suBefore = su.affection;
    const open = engine.enter(save, 'su-tang', O('su-tang'));
    assert.equal(su.affection, suBefore - 5);
    assert.equal(su.cold.turnsLeft, cfg.tension.coldTurns);
    assert.ok(open.social.beats.some((b) => b.text.includes('林小满')));
    assert.equal(save.social.heroines['su-tang'].carry, null);
    const after = await engine.sendTurn(save, 'su-tang', '对不起，那天是我不好', O('su-tang'));
    assert.ok(after.ok && after.cold.state === 'ended', 'an apology ends it: always recoverable');
    return c.option.id;
  }],

  // ---------- prompt injection ----------
  ['prompt slice: only rivals connected to her (names + vague status), her tier and last trigger; unconnected lines inject nothing', async () => {
    const llm = scriptedLLM({ turn: JSON.stringify({ narration: 'n', dialogue: [{ who: 'x', text: '嗯' }], affectionDelta: 0 }), summary: '{}', seed: '{}' });
    const { engine, save, social } = makeEngine({ cfg, llm, social: true });
    setLine(engine, social, save, 'jiang-shuying', 70, { name: 'm', weight: 1 }); // unconnected to gu
    setLine(engine, social, save, 'gu-wanqing', 30);
    await clearPending(engine, save, 'gu-wanqing');
    await engine.sendTurn(save, 'gu-wanqing', '早上好', O('gu-wanqing'));
    const sys1 = llm.calls.at(-1).messages[0].content;
    assert.ok(!sys1.includes('【社交圈'), 'nothing to say about an unconnected line');
    assert.ok(!sys1.includes('江疏映'));
    assert.ok(sys1.includes('mention（可选）') && sys1.includes('jealousyDelta（可选）'), 'reply fields are documented');
    setLine(engine, social, save, 'lu-mingzhu', 66, { name: 'm', weight: 0.75 });
    setLine(engine, social, save, 'gao-zijin', 25);
    setLine(engine, social, save, 'gu-wanqing', 30);
    save.social.heroines['gu-wanqing'].jealousy = 40;
    save.social.heroines['gu-wanqing'].lastTrigger = { kind: 'milestone', from: 'lu-mingzhu', text: '听说你最近和陆明珠走得很近', at: 1 };
    await engine.sendTurn(save, 'gu-wanqing', '你在忙吗', O('gu-wanqing'));
    const sys = llm.calls.at(-1).messages[0].content;
    const block = sys.slice(sys.indexOf('【社交圈'), sys.indexOf('醋意只能是'));
    assert.ok(block.includes('陆明珠（在商务酒会上认识，彼此欣赏又暗暗较劲）：听说你最近和陆明珠走得很近'));
    assert.ok(block.includes('一位高尔夫教练常常见面'), 'one-hop gossip, unnamed');
    assert.ok(!block.includes('高子衿'), 'gossip never names her');
    assert.ok(!block.includes('江疏映'), 'unconnected rival left out');
    assert.ok(block.includes('醋意 · 微酸') && block.includes('最近让她在意的：听说你最近和陆明珠走得很近'));
    assert.ok(!NO_DIGITS.test(block), 'no numbers: no affection, no jealousy values');
    assert.ok(sys.includes('不报复、不黑化'), 'tone guard');
    assert.ok(sys.startsWith(GUARDRAILS), 'compliance guardrails stay first and unchanged');
    // the pure slice: null when there is nothing; render is '' then
    assert.ok(social.slice(save, 'bai-yu').heard.some((h) => h.id === 'gu-wanqing' && h.channel === 'gossip'), 'bai-yu hears of gu via lin-xiaoman');
    const s = social.slice(createDefaultSave(0), 'bai-yu');
    assert.equal(s, null);
    assert.equal(renderSocialSlice(null, { name: '白羽' }), '');
    return block.length;
  }],

  // ---------- full mock path ----------
  ['mock mode, full path: milestone -> perception on open -> mention -> probe in her reply -> jealousy scene -> encounter -> carry-over', async () => {
    const now = makeClock();
    const { engine, save, social } = makeEngine({ cfg, now, social: true }); // mock LLM
    const lin = setLine(engine, social, save, 'lin-xiaoman', 45);
    await clearPending(engine, save, 'lin-xiaoman');
    await engine.sendTurn(save, 'lin-xiaoman', '你好呀', O('lin-xiaoman'));
    const su = setLine(engine, social, save, 'su-tang', 58);
    let r;
    for (let i = 0; i < 10 && !r?.stage?.first; i++) {
      await clearPending(engine, save, 'su-tang');
      r = await engine.sendTurn(save, 'su-tang', '这束花真好看，我很喜欢', O('su-tang'));
    }
    assert.ok(save.social.heroines['su-tang'].milestone, 'su-tang milestone');
    await clearPending(engine, save, 'su-tang');
    now.advance(DAY);
    engine.enter(save, 'lin-xiaoman', O('lin-xiaoman'));
    await clearPending(engine, save, 'lin-xiaoman');
    const j1 = save.social.heroines['lin-xiaoman'].jealousy;
    assert.ok(j1 >= scfg.perception.min, 'perceived su-tang');
    // mention via the mock's `mention` field: +3 from the reply crosses 30 -> probe next reply
    save.social.heroines['lin-xiaoman'].jealousy = 28;
    const m = await engine.sendTurn(save, 'lin-xiaoman', '苏糖说你常去她的店', O('lin-xiaoman'));
    assert.deepEqual(m.debug.social.mentioned, ['su-tang']);
    assert.equal(m.debug.social.jealousy.fired, 'probe');
    const p = await engine.sendTurn(save, 'lin-xiaoman', '今天想做什么', O('lin-xiaoman'));
    assert.ok(p.beats.some((b) => b.type === 'line' && b.text.includes('随口一问')), 'probing in her dialogue');
    assert.equal(save.social.heroines['lin-xiaoman'].probe, null, 'asked once');
    // ≥60 on a quiet turn plays the jealousy scene; answer it
    save.social.heroines['lin-xiaoman'].jealousy = 57;
    let scene = null;
    for (let i = 0; i < 6 && !scene; i++) {
      await clearPending(engine, save, 'lin-xiaoman');
      const t = await engine.sendTurn(save, 'lin-xiaoman', '苏糖今天也在', O('lin-xiaoman'));
      if (t.social?.kind === 'scene') scene = t;
      else if (save.social.heroines['lin-xiaoman'].jealousy < 57) save.social.heroines['lin-xiaoman'].jealousy = 57;
    }
    assert.ok(scene, 'jealousy scene played');
    await engine.choose(save, 'lin-xiaoman', 'soothe', O('lin-xiaoman'));
    // encounter by chance once both are at stage ≥2 and one is jealous ≥60 (seeded roll)
    su.affection = Math.max(su.affection, 45);
    social.snapshot(save, 'su-tang', su);
    save.social.heroines['su-tang'].jealousy = 70;
    let enc = null;
    for (let i = 0; i < 25 && !enc; i++) {
      await clearPending(engine, save, 'lin-xiaoman');
      const t = await engine.sendTurn(save, 'lin-xiaoman', `我们聊聊天吧${i}`, O('lin-xiaoman'));
      if (t.social?.kind === 'encounter') enc = t;
    }
    assert.ok(enc, 'an encounter happened');
    await engine.choose(save, 'lin-xiaoman', 'honest', O('lin-xiaoman'));
    const open = engine.enter(save, 'su-tang', O('su-tang'));
    assert.ok(open.social?.beats.length, 'su-tang remembers the encounter');
    // no line is ever locked
    await clearPending(engine, save, 'su-tang');
    assert.ok((await engine.sendTurn(save, 'su-tang', '你好', O('su-tang'))).ok);
    await clearPending(engine, save, 'lin-xiaoman');
    assert.ok((await engine.sendTurn(save, 'lin-xiaoman', '你好', O('lin-xiaoman'))).ok);
    assert.ok(lin.turns.length > 0 && Object.keys(save.stories).length === 2, 'saves intact');
    return { j1, enc: enc.social.with };
  }],
  ['character mode (free chat) reads and writes the ledger too, but never queues scene choices', async () => {
    const now = makeClock();
    const { engine, save, social } = makeEngine({ cfg, now, social: true });
    setLine(engine, social, save, 'lu-mingzhu', 70, { name: 'm', weight: 1 });
    engine.enter(save, 'gu-wanqing');
    save.heroines['gu-wanqing'].affection = 45;
    social.snapshot(save, 'gu-wanqing', save.heroines['gu-wanqing']);
    save.social.heroines['gu-wanqing'].jealousy = 50;
    const e = engine.enter(save, 'gu-wanqing');
    assert.equal(e.social.kind, 'scene');
    assert.equal(e.social.choice, null);
    assert.ok(!save.heroines['gu-wanqing'].pending?.length);
    assert.ok(e.social.beats.every((b) => !String(b.text).includes('{{nickname}}')));
    const r = await engine.sendTurn(save, 'gu-wanqing', '在吗', {});
    assert.ok(r.ok);
    assert.equal(save.social.heroines['gu-wanqing'].affection, save.heroines['gu-wanqing'].affection);
    return e.social.kind;
  }],
  ['social off (no system wired): prompts and replies are exactly as before', async () => {
    const llm = scriptedLLM({ turn: JSON.stringify({ narration: 'n', dialogue: [{ who: '苏糖', text: '嗯' }], affectionDelta: 1, jealousyDelta: 9, mention: '林小满' }), summary: '{}', seed: '{}' });
    const { engine, save } = makeEngine({ cfg, llm });
    engine.enter(save, 'su-tang', O('su-tang'));
    const r = await engine.sendTurn(save, 'su-tang', '林小满来过吗', O('su-tang'));
    const sys = llm.calls.at(-1).messages[0].content;
    assert.ok(!sys.includes('【社交圈') && !sys.includes('jealousyDelta'));
    assert.equal(r.social, null);
    assert.deepEqual(save.social.heroines, {});
    return 'ok';
  }],
];
