/** Player identity setup -> story engine prompt context, every turn. Prologue composition. */
import assert from 'node:assert/strict';
import { buildTurnMessages, renderStoryContext } from '../src/story/promptBuilder.js';
import { normalizeIdentity, resolveIdentity, defaultIdentity, fillTokens, CUSTOM_ROLE_ID } from '../src/story/identity.js';
import { createFilters } from '../src/compliance/filter.js';
import { getHeroine } from '../src/data/heroines/index.js';
import { introsOf } from '../src/story/intros.js';
import { makeEngine, scriptedLLM, testConfig, bundledRegistry } from './helpers.mjs';

const REG = bundledRegistry();
const STORY = REG.getStory('harbour-lights');
const H = getHeroine('gu-wanqing');
const REPLY = '{"narration":"夜风。","dialogue":[{"who":"顾晚晴","text":"嗯。"}],"affectionDelta":1}';
const systemOf = (call) => call.messages[0].content;

export default [
  ['identity validation: defaults, trimming, custom role, blocklist and length limits', () => {
    const f = createFilters(testConfig().compliance);
    assert.deepEqual(defaultIdentity(STORY), { nickname: '新朋友', roleId: 'guest', customRole: '', skipped: true });
    const ok = normalizeIdentity(STORY, { nickname: '  阿远 ', roleId: 'journalist' }, f);
    assert.deepEqual(ok, { ok: true, identity: { nickname: '阿远', roleId: 'journalist', customRole: '', skipped: false }, errors: [] });
    assert.equal(normalizeIdentity(STORY, { nickname: '', roleId: 'nope' }, f).identity.roleId, 'guest', 'unknown role falls back to the first preset');
    assert.equal(normalizeIdentity(STORY, { nickname: '', roleId: 'guest' }, f).identity.nickname, '新朋友');
    assert.equal(normalizeIdentity(STORY, { roleId: CUSTOM_ROLE_ID, customRole: '' }, f).ok, false);
    assert.equal(normalizeIdentity(STORY, { nickname: '一二三四五六七八九', roleId: 'guest' }, f).ok, false);
    assert.equal(normalizeIdentity(STORY, { nickname: '色情', roleId: 'guest' }, f).ok, false);
    assert.equal(normalizeIdentity(STORY, { nickname: '{{role}}', roleId: 'guest' }, f).identity.nickname, 'role', 'template braces stripped');
    const custom = normalizeIdentity(STORY, { nickname: '学长', roleId: CUSTOM_ROLE_ID, customRole: '她在伦敦读书时的同学' }, f);
    assert.equal(custom.ok, true);
    assert.deepEqual(resolveIdentity(STORY, custom.identity), { nickname: '学长', roleId: 'custom', roleName: '她在伦敦读书时的同学', roleDesc: '', custom: true });
    return custom.identity;
  }],
  ['prompt: nickname and role are rendered into the system prompt; character mode has no story block', () => {
    const cfg = testConfig();
    const { engine, save } = makeEngine({ registry: REG });
    const hs = engine.ensure(save, H.id, { storyId: STORY.id });
    const who = resolveIdentity(STORY, { nickname: '阿远', roleId: 'photographer' });
    const { messages } = buildTurnMessages({ heroine: H, hs, input: '你好', cfg, stageName: '初识', story: STORY, identity: who });
    const sys = messages[0].content;
    assert.match(sys, /【故事】《维港不夜城》/);
    assert.match(sys, /顾晚晴称呼玩家为“阿远”/);
    assert.match(sys, /玩家在这个世界里的身份：活动摄影师——被临时请来救场的独立摄影师/);
    assert.match(sys, /对玩家的称呼：阿远/, 'persona card follows the chosen nickname');
    assert.ok(STORY.worldNotes.every((w) => sys.includes(w)));
    const plain = buildTurnMessages({ heroine: H, hs: engine.ensure(save, H.id), input: '你好', cfg, stageName: '初识' }).messages[0].content;
    assert.ok(!plain.includes('【玩家身份'));
    assert.ok(!plain.includes('【故事】'));
    assert.equal(renderStoryContext(null, who, H), '');
    return sys.split('\n').filter((l) => l.includes('阿远'));
  }],
  ['engine: identity is injected into EVERY turn, and an edit takes effect on the next turn', async () => {
    const llm = scriptedLLM({ turn: REPLY, summary: '{}', seed: '{}' });
    const { engine, save } = makeEngine({ llm, registry: REG });
    assert.equal(engine.setIdentity(save, STORY.id, { nickname: '阿远', roleId: 'journalist' }).ok, true);
    engine.enter(save, H.id, { storyId: STORY.id });
    await engine.sendTurn(save, H.id, '晚宴很热闹', { storyId: STORY.id });
    await engine.sendTurn(save, H.id, '你看起来有点累', { storyId: STORY.id });
    engine.setIdentity(save, STORY.id, { nickname: 'Leo', roleId: CUSTOM_ROLE_ID, customRole: '她公益工作坊的第一位志愿者' });
    await engine.sendTurn(save, H.id, '我来帮忙', { storyId: STORY.id });
    const turns = llm.calls.filter((c) => c.kind === 'turn');
    assert.equal(turns.length, 3);
    assert.ok(systemOf(turns[0]).includes('称呼玩家为“阿远”') && systemOf(turns[0]).includes('财经记者'));
    assert.ok(systemOf(turns[1]).includes('称呼玩家为“阿远”') && systemOf(turns[1]).includes('财经记者'));
    assert.ok(systemOf(turns[2]).includes('称呼玩家为“Leo”'));
    assert.ok(systemOf(turns[2]).includes('玩家自定的身份：“她公益工作坊的第一位志愿者”'));
    return turns.map((t) => systemOf(t).match(/称呼玩家为“([^”]+)”/)[1]);
  }],
  ['story and character threads are separate saves for the same heroine', async () => {
    const llm = scriptedLLM({ turn: REPLY, summary: '{}', seed: '{}' });
    const { engine, save } = makeEngine({ llm, registry: REG });
    engine.enter(save, H.id, { storyId: STORY.id });
    await engine.sendTurn(save, H.id, '故事里的一句话', { storyId: STORY.id });
    engine.enter(save, H.id);
    await engine.sendTurn(save, H.id, '自由聊天的一句话');
    assert.equal(save.stories[STORY.id].turns[0].text, '故事里的一句话');
    assert.equal(save.heroines[H.id].turns[0].text, '自由聊天的一句话');
    assert.equal(save.stories[STORY.id].storyId, STORY.id);
    assert.ok(!systemOf(llm.calls.filter((c) => c.kind === 'turn')[1]).includes('【玩家身份'));
    assert.throws(() => engine.ensure(save, 'su-tang', { storyId: STORY.id }), /belongs to gu-wanqing/);
    return Object.keys(save.stories);
  }],
  ['prologue = story world beats (tokens filled) + her opening beats, then free play with starters', () => {
    const { engine, save } = makeEngine({ registry: REG });
    engine.setIdentity(save, STORY.id, { nickname: '阿远', roleId: 'photographer' });
    const intro = engine.enter(save, H.id, { storyId: STORY.id });
    assert.equal(intro.kind, 'prologue');
    const texts = intro.beats.filter((b) => b.type !== 'scene').map((b) => b.text);
    assert.equal(texts.length, introsOf(STORY)[0].beats.length + H.opening.beats.length);
    assert.ok(texts[2].includes('以活动摄影师的身份'), texts[2]);
    assert.ok(!texts.some((t) => t.includes('{{')));
    assert.deepEqual(texts.slice(-H.opening.beats.length), H.opening.beats.map((b) => b.text));
    assert.deepEqual(intro.beats.find((b) => b.type === 'scene'), { type: 'scene', sceneTag: H.opening.sceneTag });
    assert.deepEqual(intro.suggestions, introsOf(STORY)[0].starters);
    const hs = save.stories[STORY.id];
    assert.ok(hs.unlocked.includes(`${H.id}:opening`));
    assert.equal(hs.lastSceneTag, H.opening.sceneTag);
    assert.equal(engine.enter(save, H.id, { storyId: STORY.id }).kind, 'resume', 'prologue plays once');
    assert.equal(fillTokens('{{nickname}}是{{ role }}', resolveIdentity(STORY, hs.identity)), '阿远是活动摄影师');
    return texts.length;
  }],
  ['skipping setup plays the prologue with the story defaults', () => {
    const { engine, save } = makeEngine({ registry: REG });
    const intro = engine.enter(save, 'su-tang', { storyId: 'sugar-and-flowers' });
    assert.deepEqual(save.stories['sugar-and-flowers'].identity, defaultIdentity(REG.getStory('sugar-and-flowers')));
    assert.ok(intro.beats[2].text.includes('以加班到崩溃的打工人的身份'));
    return intro.beats[2].text;
  }],
  ['mock provider speaks the chosen nickname (identity reaches the responder too)', async () => {
    const { engine, save } = makeEngine({ registry: REG });
    engine.setIdentity(save, STORY.id, { nickname: '阿远', roleId: 'guest' });
    engine.enter(save, H.id, { storyId: STORY.id });
    const lines = [];
    for (const t of ['今晚的风很舒服', '谢谢你刚才帮我', '你平时喜欢看电影吗？', '辛苦了', '这里能看到海']) {
      const r = await engine.sendTurn(save, H.id, t, { storyId: STORY.id });
      lines.push(...r.beats.filter((b) => b.type === 'line').map((b) => b.text));
    }
    assert.ok(lines.some((l) => l.startsWith('阿远，')), lines.join(' / '));
    return lines.filter((l) => l.startsWith('阿远，')).length;
  }],
];
