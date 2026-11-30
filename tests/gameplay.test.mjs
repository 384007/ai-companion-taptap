/**
 * Supplement 2 — gameplay loop: stage behaviour prompts, heart events with blocking choices and
 * persistent flags, written episodes with goals / ratings / cold follow-ups, cold periods, tension
 * scenes, choice points, surprises, moods, daily rituals, collection and endings.
 */
import assert from 'node:assert/strict';
import { STORIES } from '../src/data/stories/index.js';
import { HEROINES, getHeroine } from '../src/data/heroines/index.js';
import { validateHeroine } from '../src/story/heroineSchema.js';
import { mainEpisodes, rateEpisode, episodeById } from '../src/story/scripted.js';
import { rollMood } from '../src/story/mood.js';
import { storyCompletion } from '../src/story/completion.js';
import { checkIn, checkinPreview } from '../src/economy/checkin.js';
import { createDefaultSave } from '../src/core/schema.js';
import { makeEngine, scriptedLLM, testConfig, makeClock, bundledRegistry, DAY } from './helpers.mjs';

const SU = 'sugar-and-flowers';
const OPTS = { storyId: SU };
const story = (id) => STORIES.find((s) => s.id === id);
const reply = (delta, extra = {}) => JSON.stringify({ narration: '风。', dialogue: [{ who: '苏糖', text: '嗯。' }], affectionDelta: delta, ...extra });
const llmOf = (delta, extra) => scriptedLLM({ turn: reply(delta, extra), summary: '{"episodeSummary":"一段时光。"}', seed: '{"title":"生成的一集","goal":"随便","hook":"无"}' });
const sys = (llm, i = -1) => llm.calls.filter((c) => c.kind === 'turn').at(i).messages[0].content;
const quiet = (over = {}) => testConfig({ surprise: { chance: 0, cooldownTurns: 6 }, ...over });

/** A started su-tang story thread with the daily bonus already used. */
function started({ llm = llmOf(1), cfg = quiet(), affection = 0, now } = {}) {
  const env = makeEngine({ llm, cfg, ...(now ? { now } : {}) });
  env.engine.enter(env.save, 'su-tang', OPTS);
  const hs = env.save.stories[SU];
  hs.affection = affection;
  hs.stageIndex = cfg.affection.stages.reduce((i, s, k) => (affection >= s.min ? k : i), 0);
  hs.daily.firstChatDone = true;
  return { ...env, hs };
}

export default [
  // ---------- data ----------
  ['every flagship story ships 4 heart-event choices, 3+ written episodes, moods, surprises and tension scenes', () => {
    const out = {};
    for (const s of STORIES) {
      const h = getHeroine(s.heroineId);
      assert.deepEqual(validateHeroine(h), [], h.id);
      for (let stage = 1; stage <= 4; stage++) {
        const ev = h.heartEvents.find((e) => e.stage === stage);
        assert.ok(ev && h.heartChoices[ev.id]?.options.length >= 2, `${h.id} stage ${stage}`);
      }
      const main = mainEpisodes(s);
      assert.ok(main.length >= 3, s.id);
      for (const e of main) assert.ok(e.goal && e.hook && e.objective && e.coldNext, `${s.id}/${e.id}`);
      assert.ok(s.episodes.some((e) => e.kind === 'mend'), `${s.id} has a cold follow-up`);
      assert.ok(h.moods.length >= 3 && h.surprises.length >= 2, h.id);
      assert.deepEqual([...new Set(h.tensions.map((t) => t.kind))].sort(), ['jealousy', 'misunderstanding'], h.id);
      out[s.id] = main.map((e) => e.title);
    }
    return out;
  }],

  // ---------- stage behaviour ----------
  ['stage behaviour prompt switches with the affection stage (story override > heroine > config)', async () => {
    const cfg = quiet();
    const { engine, save, llm, hs } = started({ llm: llmOf(0) });
    await engine.sendTurn(save, 'su-tang', '你好', OPTS);
    assert.ok(sys(llm).includes('【关系阶段 · 初识 · 行为准则】' + cfg.affection.stages[0].behaviour));
    hs.affection = 85;
    await engine.sendTurn(save, 'su-tang', '今天的花很好看', OPTS);
    const s2 = sys(llm);
    assert.ok(s2.includes('【关系阶段 · 恋人 · 行为准则】' + cfg.affection.stages[4].behaviour));
    assert.ok(!s2.includes(cfg.affection.stages[0].behaviour), 'only the current stage');
    const custom = { ...story(SU), stageBehaviour: ['A0', 'A1', 'A2', 'A3', 'A4'] };
    assert.equal(engine.behaviourFor(4, getHeroine('su-tang'), custom), 'A4');
    assert.equal(engine.behaviourFor(1, { ...getHeroine('su-tang'), stageBehaviour: [null, 'H1'] }, null), 'H1');
    const char = makeEngine({ llm: llmOf(0), cfg });
    await char.engine.sendTurn(char.save, 'su-tang', '你好');
    assert.match(sys(char.llm), /【关系阶段 · 初识 · 行为准则】/, 'character mode too');
    return [s2.match(/【关系阶段 · ([^ ]+)/)[1]];
  }],
  ['stage changes are reported both ways (celebrated up, noticed down), never silent', async () => {
    const up = started({ llm: llmOf(5), affection: 18 });
    const r = await up.engine.sendTurn(up.save, 'su-tang', '谢谢你的花', OPTS);
    assert.deepEqual([r.stage.up, r.stage.down, r.stage.from, r.stage.name], [true, false, '初识', '熟悉']);
    assert.ok(r.stage.behaviour.length > 10 && r.heartEvents[0].stageName === '熟悉');
    const down = started({ llm: llmOf(-3), affection: 21 });
    const d = await down.engine.sendTurn(down.save, 'su-tang', '你们这里也太浪费了', OPTS);
    assert.deepEqual([d.stage.down, d.stage.from, d.stage.name], [true, '熟悉', '初识']);
    assert.ok(d.affection.delta < 0, 'affection can go down');
    assert.equal(r.stage.first, true, 'first time reaching 熟悉 is celebrated');
    assert.equal(d.cold.state, 'started', 'that drop also started a cold period');
    down.hs.daily.gained = 0;
    down.hs.cold = null; // let it wear off for this check
    const back = makeEngine({ llm: llmOf(5), cfg: quiet() });
    const b = await back.engine.sendTurn(down.save, 'su-tang', '谢谢你的花，真好看', OPTS);
    assert.deepEqual([b.stage.up, b.stage.first, b.stage.regained], [true, false, true], 'regaining a stage after a drop is not a new celebration');
    return [r.stage, d.stage.name];
  }],

  // ---------- heart events ----------
  ['heart event: crossing a threshold queues a blocking scripted choice that replaces free chat', async () => {
    const { engine, save, llm, hs, wallet } = started({ llm: llmOf(5), affection: 18 });
    const r = await engine.sendTurn(save, 'su-tang', '谢谢你的花', OPTS);
    const ev = r.heartEvents[0];
    assert.equal(ev.id, 'h1');
    assert.equal(ev.choice.options.length, 3);
    assert.ok(!('beats' in ev.choice.options[0]), 'the UI only sees labels');
    assert.equal(r.pending.blocking, true);
    const calls = llm.calls.length;
    const bal = wallet.balance(save.wallet);
    const blocked = await engine.sendTurn(save, 'su-tang', '我想先聊点别的', OPTS);
    assert.equal(blocked.error, 'CHOICE_PENDING');
    assert.equal(llm.calls.length, calls, 'no LLM call');
    assert.equal(wallet.balance(save.wallet), bal, 'no turn spent');
    assert.equal(hs.events.h1, undefined, 'not complete yet');
    return blocked.choice.options.map((o) => o.id);
  }],
  ['heart event completion: the choice sets a persistent flag she remembers in later prompts and scenes', async () => {
    const { engine, save, llm, hs } = started({ llm: llmOf(5), affection: 18 });
    await engine.sendTurn(save, 'su-tang', '谢谢你的花', OPTS);
    const before = hs.affection;
    const c = await engine.choose(save, 'su-tang', 'love', OPTS);
    assert.equal(c.ok, true);
    assert.equal(c.option.flag, '收下了她画的专属杯');
    assert.ok(c.beats[0].text.includes('专属杯') || c.beats[0].text.length > 0);
    assert.equal(hs.affection - before, 3);
    assert.deepEqual(hs.events.h1, { done: true, option: 'love' });
    assert.ok(hs.keyFlags.includes('收下了她画的专属杯'));
    assert.equal(c.pending, null);
    assert.equal((await engine.choose(save, 'su-tang', 'love', OPTS)).error, 'NO_CHOICE');
    // persists through a save round trip and reaches every later prompt
    const reloaded = JSON.parse(JSON.stringify(save));
    const again = makeEngine({ llm, cfg: quiet() });
    await again.engine.sendTurn(reloaded, 'su-tang', '今天的咖啡真好喝', OPTS);
    assert.match(sys(llm), /记得的选择[^\n]*收下了她画的专属杯/);
    // callback: a later written scene reacts to the flag (e2 opening has an ifFlag beat)
    const e2 = episodeById(story(SU), 'sunflower-park');
    assert.ok(e2.opening.some((b) => b.ifFlag === '收下了她画的专属杯'));
    return hs.keyFlags;
  }],
  ['character mode keeps V1 heart events: no blocking choice, chat continues', async () => {
    const { engine, save } = makeEngine({ llm: llmOf(5), cfg: quiet() });
    const hs = engine.ensure(save, 'su-tang');
    hs.affection = 18;
    hs.daily.firstChatDone = true;
    const r = await engine.sendTurn(save, 'su-tang', '谢谢你的花');
    assert.equal(r.heartEvents[0].choice, null);
    assert.equal(r.pending, null);
    assert.equal((await engine.sendTurn(save, 'su-tang', '再聊一会儿')).ok, true);
    return hs.events;
  }],

  // ---------- episodes ----------
  ['written episode: meeting the goal closes it with a rating and opens the next written episode', async () => {
    const { engine, save, hs } = started({ llm: llmOf(5) });
    assert.equal(hs.episode.scriptId, 'fresh-start');
    assert.equal(hs.episode.goal, episodeById(story(SU), 'fresh-start').goal);
    const r1 = await engine.sendTurn(save, 'su-tang', '谢谢你，这里的咖啡很好喝', OPTS);
    const r2 = await engine.sendTurn(save, 'su-tang', '今天真是治愈的一天', OPTS);
    assert.equal(r1.episode || r2.episode, null, 'cannot complete before the minimum turns');
    const r3 = await engine.sendTurn(save, 'su-tang', '我想慢慢坐一会儿', OPTS);
    assert.equal(r3.episode.reason, 'goal_complete');
    assert.equal(r3.episode.result.outcome, 'complete');
    assert.ok(['S', 'A', 'B'].includes(r3.episode.result.rating));
    assert.equal(r3.episode.opened.scriptId, 'sunflower-park');
    assert.equal(r3.episode.opened.index, 2);
    assert.ok(r3.episode.result.beats.length && r3.episode.openingBeats.length);
    assert.deepEqual(hs.scriptLog['fresh-start'].outcome, 'complete');
    return { rating: r3.episode.result.rating, gained: r3.episode.result.gained };
  }],
  ['ratings: S/A/B from affection gained plus bonus flags', () => {
    const ep = { objective: { minGain: 4 }, bonusFlags: ['甲'] };
    const hs = (gained, flags = []) => ({ episode: { gained }, keyFlags: flags, bible: { flags: {} } });
    assert.equal(rateEpisode(ep, hs(4)).rating, 'B');
    assert.equal(rateEpisode(ep, hs(6)).rating, 'A');
    assert.equal(rateEpisode(ep, hs(7, ['甲'])).rating, 'S', '7 + 3 for the bonus flag');
    assert.equal(rateEpisode({ ...ep, rating: { S: 20, A: 15 } }, hs(12)).rating, 'B');
    return rateEpisode(ep, hs(7, ['甲']));
  }],
  ['stalling ends the episode cold into a different written follow-up, which returns to the main line', async () => {
    const { engine, save, hs, cfg } = started({ llm: llmOf(0) });
    const max = episodeById(story(SU), 'fresh-start').maxTurns;
    let r;
    for (let i = 0; i < max; i++) r = await engine.sendTurn(save, 'su-tang', `嗯嗯好的${i}`, OPTS);
    assert.equal(r.episode.reason, 'stalled');
    assert.equal(r.episode.result.outcome, 'cold');
    assert.equal(r.episode.result.rating, null);
    assert.equal(hs.episode.scriptId, 'wilted-flowers', 'the mend episode');
    assert.equal(hs.episode.returnTo, 'sunflower-park');
    assert.notDeepEqual(r.episode.result.beats, episodeById(story(SU), 'fresh-start').completeBeats);
    // mend: an apology after the minimum turns brings the main line back
    const llm2 = llmOf(3);
    const e2 = makeEngine({ llm: llm2, cfg });
    const save2 = JSON.parse(JSON.stringify(save));
    let m;
    for (const t of ['对不起，那天是我不好', '我想你了', '我们和好吧']) m = await e2.engine.sendTurn(save2, 'su-tang', t, OPTS);
    assert.equal(m.episode.result.outcome, 'complete');
    assert.equal(save2.stories[SU].episode.scriptId, 'sunflower-park');
    return [hs.scriptLog['fresh-start'].outcome, m.episode.opened.title];
  }],
  ['episode choice point: offered alongside free input at its turn; typing drops it, picking sets a bonus flag', async () => {
    const env = started({ llm: llmOf(1) });
    env.hs.episode = { ...env.hs.episode, scriptId: 'sunflower-park', index: 2, title: '向日葵公园', turnCount: 0, gained: 0 };
    const r1 = await env.engine.sendTurn(env.save, 'su-tang', '公园里人好多', OPTS);
    const r2 = await env.engine.sendTurn(env.save, 'su-tang', '你的花车真可爱', OPTS);
    assert.equal(r1.choicePoint, null);
    assert.equal(r2.choicePoint.blocking, false);
    assert.equal(r2.choicePoint.options.length, 3);
    const typed = await env.engine.sendTurn(env.save, 'su-tang', '我们去那边看看', OPTS);
    assert.equal(typed.ok, true, 'free input still allowed');
    assert.equal(env.hs.choices['episode:sunflower-park'], 'skipped');
    const pick = started({ llm: llmOf(1) });
    pick.hs.episode = { ...pick.hs.episode, scriptId: 'sunflower-park', index: 2, turnCount: 0, gained: 0 };
    await pick.engine.sendTurn(pick.save, 'su-tang', '公园里人好多', OPTS);
    await pick.engine.sendTurn(pick.save, 'su-tang', '你的花车真可爱', OPTS);
    const c = await pick.engine.choose(pick.save, 'su-tang', 'gift', OPTS);
    assert.ok(pick.hs.keyFlags.includes('把最后一束向日葵送给了小女孩'));
    assert.equal(c.affection.delta, 3);
    return c.option;
  }],

  // ---------- cold period ----------
  ['cold period: a hurtful turn starts it; gains are halved and her prompt turns cold', async () => {
    const { engine, save, llm, hs } = started({ llm: llmOf(-3), affection: 30 });
    const r = await engine.sendTurn(save, 'su-tang', '你天天加班也是活该', OPTS);
    assert.equal(r.cold.state, 'started');
    assert.ok(r.cold.beats.length);
    assert.ok(hs.cold.turnsLeft > 0);
    const warm = makeEngine({ llm: llmOf(5), cfg: quiet() });
    const r2 = await warm.engine.sendTurn(save, 'su-tang', '今天的花很好看', OPTS);
    assert.ok(r2.affection.reasons.includes('cold'), 'positive gain scaled down');
    assert.equal(r2.cold.state, 'active');
    assert.match(sys(warm.llm), /【冷淡期 · 还剩约\d轮】/);
    return [r.affection.delta, r2.affection.delta];
  }],
  ['cold period recovery: an apology ends it early; otherwise it wears off after coldTurns', async () => {
    const cfg = quiet();
    const a = started({ llm: llmOf(-3), affection: 30 });
    await a.engine.sendTurn(a.save, 'su-tang', '你天天加班也是活该', OPTS);
    const fix = makeEngine({ llm: llmOf(1), cfg });
    const r = await fix.engine.sendTurn(a.save, 'su-tang', '对不起，是我说错话了', OPTS);
    assert.deepEqual([r.cold.state, r.cold.recovered], ['ended', true]);
    assert.ok(r.cold.beats.some((b) => b.text.includes('和好花')), 'her written recovery beat');
    assert.equal(a.save.stories[SU].cold, null);
    const b = started({ llm: llmOf(-3), affection: 30 });
    await b.engine.sendTurn(b.save, 'su-tang', '你天天加班也是活该', OPTS);
    const wait = makeEngine({ llm: llmOf(0), cfg });
    const states = [];
    for (let i = 0; i < cfg.tension.coldTurns; i++) states.push((await wait.engine.sendTurn(b.save, 'su-tang', `今天天气不错${i}`, OPTS)).cold.state);
    assert.equal(states.at(-1), 'ended');
    assert.ok(states.slice(0, -1).every((s) => s === 'active'));
    // two small negatives in a row also start one
    const c = started({ llm: llmOf(-1), affection: 30 });
    const s1 = await c.engine.sendTurn(c.save, 'su-tang', '你这里一般般', OPTS);
    const s2 = await c.engine.sendTurn(c.save, 'su-tang', '也就那样吧', OPTS);
    assert.deepEqual([s1.cold.state, s2.cold.state, c.save.stories[SU].cold.reason], ['none', 'started', 'disappointed']);
    return states;
  }],
  ['tension: a jealousy line triggers her written scene with a blocking choice; a bad answer starts a cold period', async () => {
    const { engine, save, hs } = started({ llm: llmOf(0), affection: 25 });
    const r = await engine.sendTurn(save, 'su-tang', '昨天前任约我去别家喝咖啡', OPTS);
    assert.equal(r.tension.kind, 'jealousy');
    assert.equal(r.tension.choice.blocking, true);
    assert.equal((await engine.sendTurn(save, 'su-tang', '你怎么不说话', OPTS)).error, 'CHOICE_PENDING');
    const c = await engine.choose(save, 'su-tang', 'better', OPTS);
    assert.equal(c.cold.state, 'started');
    assert.ok(c.affection.delta < 0);
    assert.equal(hs.lastTensionTurn, 1);
    const again = await engine.sendTurn(save, 'su-tang', '前任又找我了', OPTS);
    assert.equal(again.tension, null, 'cooldown between tension scenes');
    return c.option;
  }],

  // ---------- mood, surprise, daily ----------
  ['mood is rolled per session from her data and changes the prompt; greeting carries it plus a turn bonus', async () => {
    const h = getHeroine('su-tang');
    const ids = ['s1', 's2', 's3', 's4', 's5', 's6'].map((s) => rollMood(h, s).id);
    assert.deepEqual(ids, ['s1', 's2', 's3', 's4', 's5', 's6'].map((s) => rollMood(h, s).id), 'deterministic per session');
    assert.ok(new Set(ids).size >= 2, 'varies between sessions');
    const now = makeClock();
    const { engine, save, wallet } = makeEngine({ llm: llmOf(1), cfg: quiet(), now });
    engine.enter(save, 'su-tang', OPTS);
    await engine.sendTurn(save, 'su-tang', '早上好', OPTS);
    const mood = h.moods.find((m) => m.id === save.stories[SU].session.moodId);
    now.advance(DAY);
    wallet.refreshDaily(save.wallet);
    const bonusBefore = save.wallet.bonus;
    const g = engine.enter(save, 'su-tang', OPTS);
    assert.equal(g.kind, 'greeting');
    assert.equal(g.bonus, quiet().economy.dailyGreetingTurns);
    assert.equal(save.wallet.bonus - bonusBefore, g.bonus, 'small turn bonus for the first open of the day');
    assert.ok(g.beats.some((b) => b.text === mood.greeting), 'mood-tinted greeting');
    assert.equal(engine.enter(save, 'su-tang', OPTS).kind, 'resume', 'once per day');
    return { mood: mood.id, bonus: g.bonus };
  }],
  ['mood reaches the prompt every turn', async () => {
    const { engine, save, llm, hs } = started({ llm: llmOf(1) });
    await engine.sendTurn(save, 'su-tang', '你好呀', OPTS);
    const mood = getHeroine('su-tang').moods.find((m) => m.id === hs.session.moodId);
    assert.ok(sys(llm).includes(`【今日状态 · ${mood.name}】${mood.prompt}`));
    return mood.id;
  }],
  ['surprise events come from her written pool on quiet turns, once each, with a cooldown', async () => {
    const cfg = testConfig({ surprise: { chance: 1, cooldownTurns: 3 } });
    const { engine, save, hs } = started({ llm: llmOf(0), cfg, affection: 25 });
    const got = [];
    for (let i = 0; i < 12; i++) {
      const r = await engine.sendTurn(save, 'su-tang', `今天的天气真不错${i}`, OPTS);
      if (r.surprise) got.push([i, r.surprise.id]);
      if (r.pending && !r.pending.blocking) await engine.choose(save, 'su-tang', r.pending.options[0].id, OPTS);
    }
    const pool = getHeroine('su-tang').surprises.map((s) => s.id);
    assert.ok(got.length >= 1 && got.length <= pool.length);
    assert.equal(new Set(got.map((g) => g[1])).size, got.length, 'each surprise once');
    for (let k = 1; k < got.length; k++) assert.ok(got[k][0] - got[k - 1][0] >= 3, 'cooldown');
    assert.ok(got.every(([, id]) => pool.includes(id)));
    return got;
  }],
  ['daily check-in: streak rewards, once per day, a missed day restarts the streak', () => {
    const cfg = testConfig().economy;
    const now = makeClock();
    const save = createDefaultSave(now());
    const a = checkIn(save, cfg, now());
    assert.deepEqual([a.ok, a.granted, a.streak, a.tomorrow], [true, cfg.checkinRewards[0], 1, cfg.checkinRewards[1]]);
    assert.equal(checkIn(save, cfg, now()).reason, 'already');
    now.advance(DAY);
    assert.equal(checkinPreview(save, cfg, now()).reward, cfg.checkinRewards[1]);
    assert.equal(checkIn(save, cfg, now()).streak, 2);
    now.advance(3 * DAY);
    assert.equal(checkIn(save, cfg, now()).streak, 1, 'missed days restart');
    assert.equal(save.wallet.bonus, cfg.checkinRewards[0] * 2 + cfg.checkinRewards[1]);
    return save.checkin;
  }],

  // ---------- collection + endings ----------
  ['ending unlock: the main SSR ending needs her final heart-event choice; the story is then cleared', async () => {
    const { engine, save, hs, registry } = started({ llm: llmOf(5), affection: 78 });
    const s = story(SU);
    const r = await engine.sendTurn(save, 'su-tang', '谢谢你一直在', OPTS);
    assert.equal(r.heartEvents[0].id, 'h4');
    assert.deepEqual(r.endings, [], 'not while her heart event is still waiting for your choice');
    const c = await engine.choose(save, 'su-tang', 'together', OPTS);
    assert.deepEqual(c.endings.map((e) => [e.id, e.rarity]), [['shop-for-you', 'SSR']]);
    const comp = storyCompletion(save, s, registry.getHeroine('su-tang'));
    assert.equal(comp.cleared, true);
    assert.equal(comp.mainEndingId, 'shop-for-you');
    assert.deepEqual(comp.parts.endings, { got: 1, total: 2 });
    assert.deepEqual(comp.parts.heart, { got: 1, total: 4 });
    assert.ok(comp.pct > 0 && comp.pct < 100);
    return comp;
  }],
  ['per-story completion counts prologue, heart events, written episodes and endings', () => {
    const save = createDefaultSave(0);
    const s = story('harbour-lights');
    const h = getHeroine('gu-wanqing');
    assert.deepEqual(storyCompletion(save, s, h), { got: 0, total: 1 + 4 + 3 + 2, pct: 0, parts: { prologue: { got: 0, total: 1 }, heart: { got: 0, total: 4 }, episodes: { got: 0, total: 3 }, endings: { got: 0, total: 2 } }, cleared: false, mainEndingId: 'no-brand' });
    save.stories['harbour-lights'] = { openingSeen: true, events: { h1: { done: true } }, scriptLog: { 'rooftop-ten-minutes': { outcome: 'complete' }, 'two-am-crisis': { outcome: 'cold' } }, endings: [] };
    assert.equal(storyCompletion(save, s, h).got, 3);
    return storyCompletion(save, s, h).pct;
  }],
  ['shipped registry still resolves every story with its written episodes', () => {
    const r = bundledRegistry();
    for (const s of r.stories()) assert.ok(s.episodes?.length >= 4, s.id);
    return r.stories().length;
  }],
];
