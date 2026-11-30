/**
 * Owner supplement (OOC refinements): multiple starting scenarios, prologue preview parity,
 * in-world status header, player note（设定卡）injection, endings, memory panel.
 */
import assert from 'node:assert/strict';
import { STORIES } from '../src/data/stories/index.js';
import { HEROINES, getHeroine } from '../src/data/heroines/index.js';
import { validateStory } from '../src/story/storySchema.js';
import { introsOf, introOf, LEGACY_INTRO_ID } from '../src/story/intros.js';
import { endingMet, newlyMetEndings, endingRequirement, hasFlag, RARITIES } from '../src/story/endings.js';
import { initWorld, advanceWorld, renderStatus } from '../src/story/status.js';
import { normalizePlayerNote, PLAYER_NOTE_MAX, resolveIdentity } from '../src/story/identity.js';
import { memorySections, memoryCount } from '../src/story/memory.js';
import { createRegistry } from '../src/story/registry.js';
import { createFilters } from '../src/compliance/filter.js';
import { n, h } from '../src/data/beats.js';
import { makeEngine, scriptedLLM, testConfig, bundledRegistry, T0 } from './helpers.mjs';

const cfg = testConfig();
const stages = cfg.affection.stages;
const filters = createFilters(cfg.compliance);
const REPLY = (extra = {}) => JSON.stringify({ narration: '风。', dialogue: [{ who: '苏糖', text: '嗯。' }], affectionDelta: 1, ...extra });
const SU = 'sugar-and-flowers';
const OPTS = { storyId: SU };
const sysOf = (call) => call.messages[0].content;

/** su-tang's story with a second starting scenario, as pure data. */
function twoIntroStory() {
  const base = structuredClone(STORIES.find((s) => s.id === SU));
  base.id = 'sugar-two-intros';
  base.intros.push({
    id: 'morning-market', title: '清晨的花市', summary: '天还没亮，她在花市挑今天的花。', sceneTag: 'park_day', startDate: '03-02', startTime: '05:40',
    beats: [n('清晨五点四十，花市刚刚开门。'), n('你作为{{role}}，抱着一箱样品，在摊位前撞见了她。')],
    starters: ['早，你也来这么早？'], firstEpisode: { title: '花市清晨', goal: '帮她挑一束今天的主花', hook: '摊主说她每周都来，只买白色的花。' },
  });
  return base;
}
const regWith = (...stories) => createRegistry({ heroines: HEROINES, stories: [...STORIES, ...stories], stages });

export default [
  // ---------- multi-intro schema ----------
  ['schema: several intros are valid; duplicate ids, bad scene/time and an empty list are rejected', () => {
    const s = twoIntroStory();
    assert.deepEqual(validateStory(s, { getHeroine, stages }), []);
    const bad = (mut) => validateStory(mut(structuredClone(s)), { getHeroine, stages });
    assert.ok(bad((x) => ((x.intros[1].id = x.intros[0].id), x)).some((e) => e.includes('duplicate intro id')));
    assert.ok(bad((x) => ((x.intros[1].sceneTag = 'moon'), x)).some((e) => e.includes('not in scene registry')));
    assert.ok(bad((x) => ((x.intros[1].startTime = '25h'), x)).some((e) => e.includes('startTime')));
    assert.ok(bad((x) => ((x.intros[1].beats = []), x)).some((e) => e.includes('needs beats')));
    assert.ok(bad((x) => ((x.intros = []), x)).some((e) => e.includes('at least one')));
    assert.ok(bad((x) => (delete x.intros, x)).some((e) => e.includes('missing intros')));
    return introsOf(s).map((i) => i.id);
  }],
  ['every bundled story ships at least one intro; the V2.0 single-prologue shape is still read as one intro', () => {
    for (const s of STORIES) assert.ok(introsOf(s).length >= 1, s.id);
    const legacy = { id: 'x', heroineId: 'su-tang', title: 't', hook: 'h', synopsis: 's', tags: ['a'], worldNotes: ['w'], roles: [{ id: 'a', name: 'A', desc: 'a' }, { id: 'b', name: 'B', desc: 'b' }], prologue: { title: '序', sceneTag: 'park_day', beats: [n('旧格式。')] }, starters: ['你好'] };
    assert.deepEqual(validateStory(legacy, { getHeroine, stages }), []);
    const [it] = introsOf(legacy);
    assert.equal(it.id, LEGACY_INTRO_ID);
    assert.deepEqual(it.starters, ['你好']);
    assert.equal(introOf(legacy, 'nope').id, LEGACY_INTRO_ID, 'unknown id falls back to the first intro');
    return STORIES.map((s) => introsOf(s)[0].id);
  }],
  ['the registry validates remote stories with several intros', () => {
    const r = bundledRegistry({ stages });
    const ok = JSON.parse(JSON.stringify(twoIntroStory()));
    const broken = { ...JSON.parse(JSON.stringify(twoIntroStory())), id: 'broken-intros', intros: [{ id: 'A b', title: '', sceneTag: 'park_day', beats: [] }] };
    const rep = r.applyRemote({ version: 'v1', heroines: [], stories: [ok, broken] });
    assert.deepEqual(rep.stories.added, ['sugar-two-intros']);
    assert.deepEqual(rep.stories.rejected.map((x) => x.id), ['broken-intros']);
    assert.equal(introsOf(r.getStory('sugar-two-intros')).length, 2);
    return rep.stories.rejected[0].errors;
  }],
  ['engine: the picked intro drives the prologue, starters, first episode and start clock; locked after start', () => {
    const story = twoIntroStory();
    const { engine, save } = makeEngine({ registry: regWith(story) });
    engine.setIdentity(save, story.id, { nickname: '阿远', roleId: 'grower' });
    assert.equal(engine.setIntro(save, story.id, 'nope').ok, false);
    assert.equal(engine.setIntro(save, story.id, 'morning-market').ok, true);
    const intro = engine.enter(save, 'su-tang', { storyId: story.id });
    assert.equal(intro.introId, 'morning-market');
    assert.equal(intro.beats[0].text, '清晨五点四十，花市刚刚开门。');
    assert.ok(intro.beats[1].text.includes('花市的年轻花农'));
    assert.deepEqual(intro.suggestions, ['早，你也来这么早？']);
    const hs = save.stories[story.id];
    assert.equal(hs.episode.title, '花市清晨');
    assert.match(intro.status.text, /^3月2日 .* · 05:40 · /);
    assert.equal(engine.setIntro(save, story.id, introsOf(story)[0].id).error, 'ALREADY_STARTED');
    return intro.status.text;
  }],
  ['detail-page preview is exactly the beats that play in-game', () => {
    const { engine, save, registry } = makeEngine();
    for (const s of STORIES) {
      engine.setIdentity(save, s.id, { nickname: '阿远', roleId: s.roles[1].id });
      const heroine = registry.getHeroine(s.heroineId);
      const preview = engine.prologueBeats(s, heroine, resolveIdentity(s, save.stories[s.id].identity), introOf(s, save.stories[s.id].introId));
      const played = engine.enter(save, s.heroineId, { storyId: s.id }).beats;
      assert.deepEqual(played, preview, s.id);
    }
    return STORIES.length;
  }],
  ['synopses are written in second person', () => {
    for (const s of STORIES) assert.ok(s.synopsis.split('。')[0].includes('你'), `${s.id}: ${s.synopsis.slice(0, 20)}`);
    return STORIES.map((s) => s.synopsis.slice(0, 6));
  }],

  // ---------- status header ----------
  ['status header: intro date/time, per-turn clock, deterministic weather, scene location', async () => {
    const llm = scriptedLLM({ turn: REPLY({ sceneTag: 'flower_cafe' }), summary: '{}', seed: '{}' });
    const { engine, save } = makeEngine({ llm });
    const intro = engine.enter(save, 'su-tang', OPTS);
    assert.match(intro.status.text, /^10月30日 周[一二三四五六日] · 15:30 · .+ · 杭州 · 公园 · 午后$/);
    const r1 = await engine.sendTurn(save, 'su-tang', '你好呀', OPTS);
    const r2 = await engine.sendTurn(save, 'su-tang', '花真好看', OPTS);
    assert.equal(r1.status.time, '15:36');
    assert.equal(r2.status.time, '15:42');
    assert.equal(r1.status.location, '杭州 · 花艺咖啡馆');
    assert.equal(r1.status.weather, r2.status.weather, 'stable within a day');
    assert.equal(save.stories[SU].turns[1].status, r1.status.text, 'stored on the turn for the log');
    assert.match(llm.calls[1].messages[1].content, /【此刻】10月30日/, 'current time reaches the prompt (memory message)');
    const plain = await makeEngine().engine.sendTurn(makeEngine().save, 'su-tang', '你好');
    assert.equal(plain.status, null, 'character mode has no status header');
    return [intro.status.text, r1.status.text];
  }],
  ['status clock: night-to-day scene change jumps to the next morning; a new episode starts a new day; rain forces rain', () => {
    const w = initWorld({ intro: { sceneTag: 'bar_night', startDate: '11-20', startTime: '23:00' }, now: T0 });
    advanceWorld(w, { sceneTag: 'bar_night', prevSceneTag: 'bar_night', minutesPerTurn: 6 });
    assert.deepEqual([w.day, w.minutes], [0, 23 * 60 + 6]);
    advanceWorld(w, { sceneTag: 'park_day', prevSceneTag: 'bar_night', minutesPerTurn: 6 });
    assert.deepEqual([w.day, w.minutes], [1, 600], 'next day 10:00');
    advanceWorld(w, { sceneTag: 'flower_cafe', prevSceneTag: 'park_day', newEpisode: true });
    assert.equal(w.day, 2);
    const s = renderStatus({ storyId: 'x', world: w, sceneTag: 'rain_street', moodTag: 'neutral', heroine: getHeroine('su-tang') });
    assert.equal(s.weather, '小雨');
    assert.equal(s.date, '11月22日');
    const again = renderStatus({ storyId: 'x', world: w, sceneTag: 'park_day', moodTag: 'neutral', heroine: null });
    assert.equal(again.weather, renderStatus({ storyId: 'x', world: w, sceneTag: 'park_day', moodTag: 'neutral', heroine: null }).weather);
    return s.text;
  }],

  // ---------- player note ----------
  ['player note: trimmed, control chars and braces stripped, 500-char cap, blocklist', () => {
    assert.deepEqual(normalizePlayerNote('  我是插画师\u0007，{{role}}\n\n\n\n怕冷  '), { ok: true, note: '我是插画师，role\n\n怕冷', errors: [] });
    assert.equal(normalizePlayerNote('字'.repeat(PLAYER_NOTE_MAX)).ok, true);
    assert.equal(normalizePlayerNote('字'.repeat(PLAYER_NOTE_MAX + 1)).ok, false);
    assert.equal(normalizePlayerNote('我想看色情内容', filters).ok, false);
    assert.equal(normalizePlayerNote('', filters).ok, true);
    return PLAYER_NOTE_MAX;
  }],
  ['player note is injected into EVERY turn next to nickname and role; edits apply next turn; never in character mode', async () => {
    const llm = scriptedLLM({ turn: REPLY(), summary: '{}', seed: '{}' });
    const { engine, save } = makeEngine({ llm });
    engine.setIdentity(save, SU, { nickname: '阿远', roleId: 'grower' });
    assert.equal(engine.setPlayerNote(save, SU, '我是自由插画师，怕冷，\n喜欢深夜的便利店。').ok, true);
    engine.enter(save, 'su-tang', OPTS);
    await engine.sendTurn(save, 'su-tang', '你好', OPTS);
    await engine.sendTurn(save, 'su-tang', '今天好冷', OPTS);
    engine.setPlayerNote(save, SU, '我其实会做甜点。');
    await engine.sendTurn(save, 'su-tang', '想尝尝我做的蛋糕吗', OPTS);
    assert.equal(engine.setPlayerNote(save, SU, '色情').ok, false);
    assert.equal(save.stories[SU].playerNote, '我其实会做甜点。', 'rejected edits are not stored');
    engine.enter(save, 'su-tang');
    await engine.sendTurn(save, 'su-tang', '自由聊天');
    const turns = llm.calls.filter((c) => c.kind === 'turn').map(sysOf);
    for (const t of turns.slice(0, 3)) {
      assert.match(t, /【玩家设定卡/);
      assert.match(t, /称呼玩家为“阿远”/);
      assert.match(t, /花市的年轻花农/);
    }
    assert.ok(turns[0].includes('“我是自由插画师，怕冷， / 喜欢深夜的便利店。”'), 'newlines flattened');
    assert.ok(turns[1].includes('自由插画师'));
    assert.ok(turns[2].includes('我其实会做甜点') && !turns[2].includes('插画师'));
    assert.ok(!turns[3].includes('设定卡'), 'character mode has no note');
    return turns.map((t) => (t.match(/【玩家设定卡[^\n]*\n“([^”]*)”/) || [])[1]);
  }],
  ['no note -> no note block; a story thread saved by V2.0 gets the new fields filled', () => {
    const { engine, save } = makeEngine();
    save.stories[SU] = { ...structuredClone(engine.ensure(save, 'su-tang', OPTS)) };
    delete save.stories[SU].playerNote;
    delete save.stories[SU].endings;
    delete save.stories[SU].introId;
    delete save.stories[SU].world;
    const hs = engine.ensure(save, 'su-tang', OPTS);
    assert.deepEqual([hs.playerNote, hs.endings, hs.introId, hs.world], ['', [], introsOf(STORIES.find((s) => s.id === SU))[0].id, null]);
    assert.equal(engine.identityOf(STORIES.find((s) => s.id === SU), hs).note, '');
    return 'ok';
  }],

  // ---------- endings ----------
  ['ending conditions: minStage, maxStage, heart:<event>, flag substring, anyFlags, minEpisode, minTurns', () => {
    const { engine, save } = makeEngine();
    const hs = engine.ensure(save, 'su-tang', OPTS);
    const opts = { stages, heroineId: 'su-tang' };
    const E = (conditions) => ({ id: 'e', title: 't', rarity: 'R', summary: 's', beats: [n('x')], conditions });
    hs.affection = 65;
    assert.equal(endingMet(E({ minStage: 'ambiguous' }), hs, opts).met, true);
    assert.deepEqual(endingMet(E({ minStage: 'lover' }), hs, opts).missing, ['minStage:lover']);
    assert.equal(endingMet(E({ maxStage: 'familiar' }), hs, opts).met, false);
    assert.equal(hasFlag(hs, 'su-tang', 'heart:h3'), false);
    hs.unlocked.push('su-tang:h3');
    assert.equal(endingMet(E({ flags: ['heart:h3'] }), hs, opts).met, true);
    hs.bible.flags['约好周末去花市'] = true;
    assert.equal(endingMet(E({ flags: ['花市'] }), hs, opts).met, true, 'substring match on long-term flags');
    assert.equal(endingMet(E({ anyFlags: ['海边', '花市'] }), hs, opts).met, true);
    assert.equal(endingMet(E({ anyFlags: ['海边'] }), hs, opts).met, false);
    assert.equal(endingMet(E({ minEpisode: 2 }), hs, opts).met, false);
    hs.stats.totalTurns = 30;
    assert.equal(endingMet(E({ minTurns: 30, minStage: 'heartbeat', flags: ['heart:h3', '花市'] }), hs, opts).met, true);
    return endingMet(E({ minStage: 'lover', minEpisode: 3, flags: ['heart:h4'] }), hs, opts).missing;
  }],
  ['every flagship story ships valid endings with rarities and stage ids', () => {
    for (const s of STORIES) {
      assert.ok(s.endings?.length >= 1, s.id);
      assert.deepEqual(validateStory(s, { getHeroine, stages }), [], s.id);
      for (const e of s.endings) assert.ok(RARITIES.includes(e.rarity));
    }
    const bad = structuredClone(STORIES[0]);
    bad.endings.push({ id: 'bad', title: 't', rarity: 'UR', summary: 's', beats: [n('x')], conditions: { minStage: 'soulmate' } }, { ...bad.endings[0] });
    const errs = validateStory(bad, { getHeroine, stages });
    assert.ok(errs.some((e) => e.includes('rarity')) && errs.some((e) => e.includes('unknown stage')) && errs.some((e) => e.includes('duplicate ending')));
    return STORIES.map((s) => s.endings.map((e) => e.rarity).join('/'));
  }],
  ['engine checks endings periodically: SSR reached once at lover + final heart event, beats personalised', async () => {
    const llm = scriptedLLM({ turn: REPLY({ affectionDelta: 5 }), summary: '{}', seed: '{}' });
    const testCfg = testConfig({ story: { endingCheckEvery: 3 } });
    const { engine, save } = makeEngine({ llm, cfg: testCfg });
    engine.setIdentity(save, SU, { nickname: '阿远', roleId: 'grower' });
    engine.enter(save, 'su-tang', OPTS);
    const hs = save.stories[SU];
    hs.affection = 85;
    hs.stageIndex = 4;
    hs.unlocked.push('su-tang:h4');
    hs.daily.firstChatDone = true;
    const r1 = await engine.sendTurn(save, 'su-tang', '今天的花很好看', OPTS); // turn 1: not a check turn
    const r2 = await engine.sendTurn(save, 'su-tang', '我们一起去花市吧', OPTS); // turn 2
    const r3 = await engine.sendTurn(save, 'su-tang', '你笑起来真好看', OPTS); // turn 3: periodic check
    assert.deepEqual([r1.endings.length, r2.endings.length], [0, 0]);
    assert.deepEqual(r3.endings.map((e) => [e.id, e.rarity]), [['shop-for-you', 'SSR']]);
    assert.ok(r3.endings[0].beats.some((b) => b.text.startsWith('阿远，')), 'nickname filled');
    assert.deepEqual(hs.endings.map((e) => e.id), ['shop-for-you']);
    for (let i = 0; i < 3; i++) await engine.sendTurn(save, 'su-tang', `再聊一会儿${i}`, OPTS);
    assert.equal(hs.endings.length, 1, 'recorded once');
    assert.deepEqual(engine.checkEndings(save, SU), []);
    return hs.endings;
  }],
  ['a stage crossing triggers an immediate ending check; the slow-burn N ending needs episodes and a low stage', async () => {
    const story = STORIES.find((s) => s.id === SU);
    const { engine, save } = makeEngine({ llm: scriptedLLM({ turn: REPLY({ affectionDelta: 5 }), summary: '{}', seed: '{}' }), cfg: testConfig({ story: { endingCheckEvery: 50 } }) });
    engine.enter(save, 'su-tang', OPTS);
    const hs = save.stories[SU];
    hs.affection = 79;
    hs.unlocked.push('su-tang:h4');
    hs.daily.firstChatDone = true;
    const r = await engine.sendTurn(save, 'su-tang', '我想一直陪着你', OPTS);
    assert.equal(r.stage.up, true);
    assert.deepEqual(r.endings.map((e) => e.id), ['shop-for-you']);
    const nEnd = story.endings.find((e) => e.rarity === 'N');
    const t = { ...structuredClone(hs), endings: [], affection: 10, episode: { ...hs.episode, index: 6 } };
    assert.equal(endingMet(nEnd, t, { stages, heroineId: 'su-tang' }).met, true);
    assert.equal(endingMet(nEnd, { ...t, affection: 45 }, { stages, heroineId: 'su-tang' }).met, false);
    assert.deepEqual(newlyMetEndings(story, t, { stages, heroineId: 'su-tang' }).map((e) => e.id), [nEnd.id]);
    assert.equal(endingRequirement(story.endings[0], { stages, heroine: getHeroine('su-tang') }), '好感达到「恋人」 · 经历心动事件「只为你开的店」');
    return endingRequirement(nEnd, { stages, heroine: getHeroine('su-tang') });
  }],

  // ---------- memory panel ----------
  ['memory panel lists the thread\'s long-term memory (bible facts, flags, promises, episodes), read-only', async () => {
    const llm = scriptedLLM({
      turn: REPLY({ flagsSet: ['约好周末去花市'] }),
      summary: JSON.stringify({ episodeSummary: '你们第一次聊了很久。', bibleUpdates: { promises: ['周末去花市'], relationships: ['常客'], openHooks: ['那张明信片'] } }),
      seed: '{"title":"新的一周","goal":"去花市","hook":"她欲言又止"}',
    });
    const { engine, save } = makeEngine({ llm, cfg: testConfig({ story: { episodeLength: 2 } }) });
    engine.enter(save, 'su-tang', OPTS);
    const hs = save.stories[SU];
    assert.deepEqual(memorySections(hs), []);
    await engine.sendTurn(save, 'su-tang', '周末一起去花市吧', OPTS);
    await engine.sendTurn(save, 'su-tang', '说好了哦', OPTS);
    const before = JSON.stringify(hs);
    const sections = memorySections(hs);
    assert.equal(JSON.stringify(hs), before, 'reading does not mutate');
    const byId = Object.fromEntries(sections.map((s) => [s.id, s.items]));
    assert.ok(byId.facts.includes('约好周末去花市'));
    assert.deepEqual(byId.promises, ['周末去花市']);
    assert.ok(byId.episodes[0].includes('你们第一次聊了很久'));
    assert.ok(memoryCount(hs) >= 5);
    return sections.map((s) => s.id);
  }],
];
