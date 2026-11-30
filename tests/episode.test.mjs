import assert from 'node:assert/strict';
import { makeEngine, testConfig, scriptedLLM } from './helpers.mjs';
import { buildTurnMessages } from '../src/story/promptBuilder.js';
import { messagesTokens } from '../src/story/tokens.js';
import { getHeroine } from '../src/data/heroines/index.js';

const INPUTS = ['你好，今晚的派对很热闹', '谢谢你刚才帮我解围', '你平时喜欢看电影吗？', '（把外套递给她）', '这里的海风真舒服', '你累不累？', '我请你喝一杯吧', '你的工作一定很辛苦'];

async function play(engine, save, id, n) {
  const results = [];
  for (let i = 0; i < n; i++) results.push(await engine.sendTurn(save, id, `${INPUTS[i % INPUTS.length]}${i >= INPUTS.length ? `（${i}）` : ''}`));
  return results;
}

export default [
  ['episode closes after episodeLength turns; mock LLM writes summary and seeds the next episode', async () => {
    const { engine, save, cfg } = makeEngine();
    engine.enter(save, 'gu-wanqing');
    const res = await play(engine, save, 'gu-wanqing', cfg.story.episodeLength);
    const hs = save.heroines['gu-wanqing'];
    const last = res[res.length - 1];
    assert.ok(res.slice(0, -1).every((r) => r.ok && !r.episode));
    assert.equal(last.episode.reason, 'length');
    assert.equal(last.episode.summarySource, 'llm');
    assert.equal(last.episode.seedSource, 'llm');
    assert.equal(hs.episodes.length, 1);
    assert.match(hs.episodes[0].summary, /第1话「维港夜色」/);
    assert.equal(hs.episode.index, 2);
    assert.equal(hs.episode.title, getHeroine('gu-wanqing').episodeSeeds[0].title);
    assert.equal(hs.episode.turnCount, 0);
    assert.ok(hs.bible.openHooks.length >= 1, 'closing hook carried into the bible');
    return { summary: hs.episodes[0].summary, next: hs.episode.title, affection: hs.affection };
  }],
  ['episodes are infinite: seeds cycle with lap suffixes, never run out', async () => {
    const cfg = testConfig({ story: { episodeLength: 2, episodeMinLength: 1 } });
    const { engine, save } = makeEngine({ cfg });
    const heroine = getHeroine('su-tang');
    await play(engine, save, 'su-tang', 2 * (heroine.episodeSeeds.length + 3));
    const hs = save.heroines['su-tang'];
    assert.equal(hs.episode.index, heroine.episodeSeeds.length + 4);
    assert.ok(hs.episodes.length === heroine.episodeSeeds.length + 3);
    assert.ok(/·续\d/.test(hs.episode.title), hs.episode.title);
    return hs.episodes.map((e) => e.title);
  }],
  ['LLM may close an arc early via episodeSummary, but not before episodeMinLength', async () => {
    const llm = scriptedLLM({
      turn: '{"narration":"n","dialogue":[{"who":"苏糖","text":"嗯"}],"affectionDelta":1,"episodeSummary":"她答应了周末去花市。"}',
      summary: () => { throw new Error('summary endpoint down'); },
      seed: '{"title":"花市清晨","goal":"陪她挑花","hook":"摊主欲言又止"}',
    });
    const { engine, save, cfg } = makeEngine({ llm });
    const r = await play(engine, save, 'su-tang', cfg.story.episodeMinLength);
    assert.ok(r.slice(0, -1).every((x) => !x.episode));
    const closed = r[r.length - 1].episode;
    assert.equal(closed.reason, 'arc_complete');
    assert.equal(closed.summarySource, 'local', 'falls back to the in-turn summary hint');
    assert.equal(save.heroines['su-tang'].episodes[0].summary, '她答应了周末去花市。');
    assert.equal(save.heroines['su-tang'].episode.title, '花市清晨');
    return closed.opened;
  }],
  ['summary and seed both failing still rolls the episode with local fallbacks', async () => {
    const llm = scriptedLLM({ turn: '{"narration":"n","dialogue":[],"affectionDelta":1}', summary: new Error('down'), seed: 'not json at all' });
    const cfg = testConfig({ story: { episodeLength: 3 } });
    const { engine, save } = makeEngine({ cfg, llm });
    const r = await play(engine, save, 'cheng-mo', 3);
    const ep = r[2].episode;
    assert.equal(ep.summarySource, 'local');
    assert.equal(ep.seedSource, 'local');
    assert.equal(save.heroines['cheng-mo'].episode.title, getHeroine('cheng-mo').episodeSeeds[0].title);
    return ep.closed.summary;
  }],
  ['old summaries fold into the chronicle; stored turns are capped', async () => {
    const cfg = testConfig({ story: { episodeLength: 1, episodeMinLength: 1, summariesStoredMax: 3, storedTurnsMax: 10 } });
    const { engine, save } = makeEngine({ cfg });
    await play(engine, save, 'bai-yu', 8);
    const hs = save.heroines['bai-yu'];
    assert.equal(hs.episodes.length, 3);
    assert.equal(hs.episodes[0].index, 6);
    assert.match(hs.bible.chronicle, /第1话/);
    assert.ok(hs.turns.length <= 10);
    return hs.bible.chronicle.length;
  }],
  ['prompt assembly stays under the token budget with huge memory', () => {
    const cfg = testConfig({ story: { tokenBudget: 2600 } });
    const heroine = getHeroine('jiang-shuying');
    const { engine, save } = makeEngine({ cfg });
    const hs = engine.ensure(save, heroine.id);
    const long = '她看着窗外的光，想起很多年前的一个下午。'.repeat(8);
    for (let i = 0; i < 40; i++) hs.turns.push(i % 2 ? { role: 'heroine', narration: long, dialogue: [{ who: heroine.name, text: long }], text: long } : { role: 'player', text: long });
    for (let i = 1; i <= 40; i++) hs.episodes.push({ index: i, title: `第${i}集`, summary: long });
    for (let i = 0; i < 24; i++) hs.bible.facts.push(`事实${i}：${long.slice(0, 30)}`);
    const { messages, tokens, included } = buildTurnMessages({ heroine, hs, input: '今晚的展览很美', cfg, stageName: '初识' });
    assert.ok(tokens <= cfg.story.tokenBudget, `tokens ${tokens}`);
    assert.equal(messages[0].role, 'system');
    assert.equal(messages[messages.length - 1].content, '今晚的展览很美');
    assert.ok(included.turns <= cfg.story.recentTurnsVerbatim);
    assert.equal(tokens, messagesTokens(messages));
    assert.ok(included.turns > 0, 'recent turns still present');
    // a budget below the fixed floor still yields a valid prompt (bible dropped, system kept)
    const tiny = buildTurnMessages({ heroine, hs, input: 'x', cfg: testConfig({ story: { tokenBudget: 1700 } }), stageName: '初识' });
    assert.equal(tiny.included.turns + tiny.included.summaries, 0);
    assert.equal(tiny.messages[0].role, 'system');
    return { tokens, included, tiny: tiny.tokens };
  }],
  ['recent turns (tier a) limited to last 12 verbatim', () => {
    const cfg = testConfig();
    const heroine = getHeroine('lu-mingzhu');
    const { engine, save } = makeEngine({ cfg });
    const hs = engine.ensure(save, heroine.id);
    for (let i = 0; i < 30; i++) hs.turns.push({ role: i % 2 ? 'heroine' : 'player', text: `t${i}`, dialogue: [{ who: heroine.name, text: `t${i}` }] });
    const { messages, included } = buildTurnMessages({ heroine, hs, input: 'x', cfg, stageName: '初识' });
    assert.equal(included.turns, 12);
    assert.equal(messages[2].content, 't18');
    return included;
  }],
];
