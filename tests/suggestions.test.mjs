/** Suggested replies: parsing, engine cleaning, mock generation, chip controller + DOM chip send. */
import assert from 'node:assert/strict';
import { parseStoryResponse, toSuggestions } from '../src/story/parser.js';
import { createSuggestionController } from '../src/ui/components/suggestions.js';
import { makeEngine, scriptedLLM, installFakeDom, bundledRegistry } from './helpers.mjs';

const P = (raw) => parseStoryResponse(raw, { heroineName: '苏糖' });
const STORY = 'sugar-and-flowers';
const OPTS = { storyId: STORY };

export default [
  ['parser: suggestions as strings, objects, numbered lists or a joined string; deduped and capped', () => {
    const base = '"narration":"n","dialogue":[{"who":"苏糖","text":"嗯"}]';
    assert.deepEqual(P(`{${base},"suggestions":["你好","（递给她花）","你好"]}`).suggestions, ['你好', '（递给她花）']);
    assert.deepEqual(P(`{${base},"suggestions":[{"text":"一"},{"label":"二"},"三","四"]}`).suggestions, ['一', '二', '三', '四']);
    assert.equal(P(`{${base},"suggestions":["1","2","3","4","5","6","7"]}`).suggestions.length, 5, 'spare candidates for the engine');
    assert.deepEqual(P(`{${base},"suggestions":"1. 我也喜欢\\n2. 下次一起去"}`).suggestions, ['我也喜欢', '下次一起去']);
    assert.deepEqual(P(`{${base},"replies":["别名字段"]}`).suggestions, ['别名字段']);
    assert.equal(toSuggestions(['很'.repeat(50)])[0].length, 30);
    return P(`{${base},"suggestions":["“引号”"]}`).suggestions;
  }],
  ['parser tolerates absent or malformed suggestions (never throws, always an array)', () => {
    for (const raw of ['{"narration":"n"}', '{"narration":"n","suggestions":null}', '{"narration":"n","suggestions":42}', '{"narration":"n","suggestions":{}}', 'plain prose only', '', '{"narration":"cut","suggestions":["a","b']) {
      const r = P(raw);
      assert.ok(Array.isArray(r.suggestions), raw);
    }
    assert.deepEqual(P('{"narration":"n"}').suggestions, []);
    assert.deepEqual(P('{"narration":"cut","suggestions":["a","b').suggestions, ['a'], 'truncated JSON is repaired; the cut-off item is dropped');
    assert.deepEqual(P('{"narration": "雨停了", "suggestions": ["走吧", "等等"] "affectionDelta": 2 !!! }}}').suggestions, ['走吧', '等等'], 'salvage path');
    return 'ok';
  }],
  ['engine cleans suggestions: blocked lines dropped, no echo of the input, max 3, stored on the thread', async () => {
    const turn = JSON.stringify({ narration: 'n', dialogue: [{ who: '苏糖', text: '嗯' }], affectionDelta: 1, suggestions: ['我想看你的花', '发张裸照', '我想看你的花', '今天的花很好看', '第四条', '第五条', '第六条'] });
    const { engine, save } = makeEngine({ llm: scriptedLLM({ turn, summary: '{}', seed: '{}' }) });
    assert.equal(engine.enter(save, 'su-tang', OPTS).kind, 'prologue');
    const r = await engine.sendTurn(save, 'su-tang', '今天的花很好看', OPTS);
    assert.deepEqual(r.suggestions, ['我想看你的花', '第四条', '第五条']);
    assert.deepEqual(save.stories[STORY].lastSuggestions, r.suggestions);
    assert.deepEqual(engine.enter(save, 'su-tang', OPTS).suggestions, r.suggestions, 'resume re-shows the last chips');
    const none = makeEngine({ llm: scriptedLLM({ turn: '{"narration":"n","dialogue":[]}' }) });
    assert.deepEqual((await none.engine.sendTurn(none.save, 'su-tang', '你好呀', OPTS)).suggestions, []);
    return r.suggestions;
  }],
  ['mock provider produces 2-3 plausible first-person suggestions on most turns', async () => {
    const { engine, save } = makeEngine();
    engine.setIdentity(save, STORY, { nickname: '阿远', roleId: 'grower' });
    engine.enter(save, 'su-tang', OPTS);
    const counts = [];
    for (const t of ['你好', '谢谢你的花', '今天好累啊', '你喜欢什么花？', '（递给她一杯热茶）', '我们去西湖走走吧', '这家店真好', '你笑起来很好看']) {
      const r = await engine.sendTurn(save, 'su-tang', t, OPTS);
      counts.push(r.suggestions.length);
      for (const sgg of r.suggestions) {
        assert.ok(sgg.length <= 16, sgg);
        assert.notEqual(sgg, t);
      }
    }
    assert.ok(counts.filter((n) => n >= 2).length >= 6, counts.join(','));
    assert.ok(counts.every((n) => n === 0 || (n >= 2 && n <= 3)));
    return counts;
  }],
  ['chip controller: pick sends the chip text once, then clears; disabled chips do nothing', () => {
    const sent = [];
    const ctl = createSuggestionController({ onSend: (t) => sent.push(t) });
    ctl.set(['  一 ', '二', '二', '', '三', '四']);
    assert.deepEqual(ctl.items, ['一', '二', '三']);
    ctl.setEnabled(false);
    assert.equal(ctl.pick(0), null);
    ctl.setEnabled(true);
    assert.equal(ctl.pick(1), '二');
    assert.deepEqual(sent, ['二']);
    assert.deepEqual(ctl.items, [], 'chips clear after sending');
    assert.equal(ctl.pick(0), null);
    return sent;
  }],
  ['tapping a rendered chip sends its text as the player turn through the engine', async () => {
    const uninstall = installFakeDom();
    try {
      const { createSuggestionChips } = await import('../src/ui/components/suggestions.js');
      const { engine, save } = makeEngine({ registry: bundledRegistry() });
      const intro = engine.enter(save, 'su-tang', OPTS);
      let pending = null;
      const chips = createSuggestionChips({ onSend: (text) => (pending = engine.sendTurn(save, 'su-tang', text, OPTS)) });
      chips.set(intro.suggestions);
      const buttons = chips.root.children[0].children;
      assert.equal(buttons.length, intro.suggestions.length);
      assert.equal(chips.root.classList.contains('hide'), false);
      assert.equal(buttons[1].textContent, intro.suggestions[1]);
      buttons[1].click();
      const res = await pending;
      assert.ok(res.ok);
      const hs = save.stories[STORY];
      assert.equal(hs.turns[0].role, 'player');
      assert.equal(hs.turns[0].text, intro.suggestions[1], 'the chip text is the player turn');
      assert.equal(chips.root.children[0].children.length, 0, 'chips cleared after send');
      assert.equal(chips.root.classList.contains('hide'), true);
      chips.set(res.suggestions);
      chips.setEnabled(false);
      const before = hs.turns.length;
      chips.root.children[0].children[0]?.click();
      assert.equal(hs.turns.length, before, 'locked chips cannot send while a turn is in flight');
      return hs.turns[0].text;
    } finally {
      uninstall();
    }
  }],
];
