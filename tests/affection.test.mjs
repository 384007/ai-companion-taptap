import assert from 'node:assert/strict';
import { stageIndexFor, stageInfo, applyAffection, computeDelta } from '../src/story/affection.js';
import { createHeroineSave } from '../src/core/schema.js';
import { getHeroine } from '../src/data/heroines/index.js';
import { testConfig, makeEngine, scriptedLLM } from './helpers.mjs';

const cfg = testConfig();
const A = cfg.affection;
const heroine = getHeroine('gao-zijin');
const fresh = () => {
  const hs = createHeroineSave(heroine, 0);
  hs.daily = { day: 'x', gained: 0, firstChatDone: true, greeted: true };
  return hs;
};

export default [
  ['5 stages with thresholds 0/20/40/60/80', () => {
    const table = [0, 19, 20, 39, 40, 59, 60, 79, 80, 100].map((v) => stageIndexFor(v, A.stages));
    assert.deepEqual(table, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    assert.deepEqual(A.stages.map((s) => s.name), ['初识', '熟悉', '心动', '暧昧', '恋人']);
    assert.equal(stageInfo(30, A.stages).progress, 0.5);
    assert.equal(stageInfo(100, A.stages).progress, 1);
    return table;
  }],
  ['crossing thresholds reports every stage crossed, clamps to 0..100', () => {
    const hs = fresh();
    hs.affection = 18;
    assert.deepEqual(applyAffection(hs, 3, A).crossed, [1]);
    hs.affection = 15;
    assert.deepEqual(applyAffection(hs, 50, A).crossed, [1, 2, 3]);
    hs.affection = 98;
    const r = applyAffection(hs, 6, A);
    assert.equal(r.after, 100);
    hs.affection = 2;
    assert.equal(applyAffection(hs, -6, A).after, 0);
    assert.deepEqual(applyAffection(hs, 0, A).crossed, []);
    return 'ok';
  }],
  ['dropping below a threshold and re-crossing does not re-trigger (handled by unlock list)', async () => {
    const { engine, save } = makeEngine({ llm: scriptedLLM({ turn: '{"narration":"n","dialogue":[],"affectionDelta":5}', summary: '{}', seed: '{}' }) });
    const hs = engine.ensure(save, 'gao-zijin');
    hs.affection = 19;
    const r1 = await engine.sendTurn(save, 'gao-zijin', '今天一起练球吧');
    assert.equal(r1.heartEvents.length, 1);
    hs.affection = 18;
    const r2 = await engine.sendTurn(save, 'gao-zijin', '我们再来一局');
    assert.equal(r2.heartEvents.length, 0);
    return [r1.heartEvents[0].id, r2.heartEvents.length];
  }],
  ['engine owns the number: LLM delta is clamped and weighted', () => {
    const hs = fresh();
    const big = computeDelta({ llmDelta: 99, input: '今天的天气真不错呀', heroine, hs, cfg: A });
    assert.equal(big.llm, A.llmDeltaMax);
    assert.equal(big.delta, Math.round(A.llmDeltaMax * A.llmWeight));
    const neg = computeDelta({ llmDelta: -99, input: '今天的天气真不错呀', heroine, hs, cfg: A });
    assert.equal(neg.llm, A.llmDeltaMin);
    return [big.delta, neg.delta];
  }],
  ['persona likes add, dislikes subtract', () => {
    const hs = fresh();
    const like = computeDelta({ llmDelta: 0, input: '我们去比赛吧', heroine, hs, cfg: A });
    const dislike = computeDelta({ llmDelta: 0, input: '算了，放弃吧', heroine, hs, cfg: A });
    assert.equal(like.delta, A.likeBonus);
    assert.equal(dislike.delta, A.dislikePenalty);
    return [like.reasons, dislike.reasons];
  }],
  ['too-short and repeated inputs cannot gain affection', () => {
    const hs = fresh();
    assert.ok(computeDelta({ llmDelta: 5, input: '嗯', heroine, hs, cfg: A }).delta <= 0);
    hs.turns.push({ role: 'player', text: '你今天真好看' });
    const rep = computeDelta({ llmDelta: 5, input: '你今天真好看', heroine, hs, cfg: A });
    assert.ok(rep.delta <= 0);
    assert.ok(rep.reasons.includes('repeat'));
    return 'ok';
  }],
  ['daily first-chat bonus and daily gain cap', () => {
    const hs = fresh();
    hs.daily.firstChatDone = false;
    const first = computeDelta({ llmDelta: 0, input: '早上好，教练', heroine, hs, cfg: A });
    assert.equal(first.delta, A.dailyFirstChatBonus);
    hs.daily.firstChatDone = true;
    hs.daily.gained = A.dailyGainCap - 1;
    const capped = computeDelta({ llmDelta: 5, input: '我们去比赛吧，加油', heroine, hs, cfg: A });
    assert.equal(capped.delta, 1);
    assert.ok(capped.reasons.includes('daily_cap'));
    return [first.delta, capped.delta];
  }],
  ['crossing a threshold via a turn triggers that stage heart event and unlocks it in the gallery', async () => {
    const { engine, save } = makeEngine({ llm: scriptedLLM({ turn: '{"narration":"n","dialogue":[{"who":"高子衿","text":"好！"}],"affectionDelta":5}', summary: '{}', seed: '{}' }) });
    const hs = engine.ensure(save, 'gao-zijin');
    hs.affection = 38;
    hs.daily.firstChatDone = true;
    const r = await engine.sendTurn(save, 'gao-zijin', '我想挑战一下，来比赛');
    assert.equal(r.stage.up, true);
    assert.equal(r.stage.name, '心动');
    assert.equal(r.heartEvents[0].id, 'h2');
    assert.ok(hs.unlocked.includes('gao-zijin:h2'));
    return r.affection;
  }],
];
