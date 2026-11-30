import assert from 'node:assert/strict';
import { parseStoryResponse, parseJsonLoose, repairJson } from '../src/story/parser.js';

const NAME = '顾晚晴';
const P = (raw) => parseStoryResponse(raw, { heroineName: NAME });

export default [
  ['valid JSON parses exactly', () => {
    const r = P('{"narration":"风很轻。","dialogue":[{"who":"顾晚晴","text":"你来了。"}],"affectionDelta":2,"sceneTag":"hk_rooftop","moodTag":"happy","episodeSummary":"","flagsSet":["约好看电影"]}');
    assert.equal(r.source, 'json');
    assert.equal(r.narration, '风很轻。');
    assert.deepEqual(r.dialogue, [{ who: '顾晚晴', text: '你来了。' }]);
    assert.equal(r.affectionDelta, 2);
    assert.equal(r.sceneTag, 'hk_rooftop');
    assert.deepEqual(r.flagsSet, ['约好看电影']);
    return r;
  }],
  ['fenced ```json block with chatter around it', () => {
    const r = P('好的，以下是回复：\n```json\n{"narration":"夜色。","dialogue":[{"who":"顾晚晴","text":"嗯。"}],"affectionDelta":1}\n```\n希望满意');
    assert.equal(r.source, 'json');
    assert.equal(r.narration, '夜色。');
    assert.equal(r.dialogue[0].text, '嗯。');
    return r.source;
  }],
  ['trailing commas and bare keys are repaired', () => {
    const r = P('{narration: "灯亮了。", dialogue: [{who: "顾晚晴", text: "走吧。",},], affectionDelta: 3,}');
    assert.equal(r.source, 'repaired');
    assert.equal(r.narration, '灯亮了。');
    assert.equal(r.dialogue[0].text, '走吧。');
    assert.equal(r.affectionDelta, 3);
    return r.source;
  }],
  ['truncated output (cut mid-string) is closed and parsed', () => {
    const r = P('{"narration":"她转过身","dialogue":[{"who":"顾晚晴","text":"我想告诉你一件');
    assert.equal(r.source, 'repaired');
    assert.equal(r.narration, '她转过身');
    assert.equal(r.dialogue[0].text, '我想告诉你一件');
    return r.dialogue;
  }],
  ['raw newlines inside strings and single quotes are repaired', () => {
    const r = P("{'narration': '第一行\n第二行', 'dialogue': [{'who': '顾晚晴', 'text': '好'}]}");
    assert.equal(r.narration, '第一行\n第二行');
    assert.equal(r.dialogue[0].text, '好');
    return r.source;
  }],
  ['dialogue given as plain string / string array / alternate keys', () => {
    assert.deepEqual(P('{"narration":"","dialogue":"你好呀"}').dialogue, [{ who: NAME, text: '你好呀' }]);
    assert.deepEqual(P('{"dialogue":["一","二"]}').dialogue.map((d) => d.text), ['一', '二']);
    assert.deepEqual(P('{"dialogue":[{"speaker":"服务生","line":"请慢用"}]}').dialogue, [{ who: '服务生', text: '请慢用' }]);
    return 'ok';
  }],
  ['affectionDelta as string "+4" and flags as comma string', () => {
    const r = P('{"narration":"x","affectionDelta":"+4","flagsSet":"约定A，约定B"}');
    assert.equal(r.affectionDelta, 4);
    assert.deepEqual(r.flagsSet, ['约定A', '约定B']);
    return r.affectionDelta;
  }],
  ['plain prose with "名字：台词" lines falls back to narration + dialogue', () => {
    const r = P('她把酒杯放下，看向远处。\n顾晚晴：「今晚的风真好。」\n服务生：您的香槟。');
    assert.equal(r.source, 'text');
    assert.equal(r.narration, '她把酒杯放下，看向远处。');
    assert.deepEqual(r.dialogue, [
      { who: '顾晚晴', text: '今晚的风真好。' },
      { who: '服务生', text: '您的香槟。' },
    ]);
    return r;
  }],
  ['total garbage becomes narration, never throws or returns empty', () => {
    for (const raw of ['', '}{', '```', '!!!', null, undefined, '{"foo":1}']) {
      const r = P(raw);
      assert.ok(r.narration.length > 0 || r.dialogue.length > 0, `input ${JSON.stringify(raw)}`);
      assert.equal(typeof r.affectionDelta, 'number');
    }
    return 'ok';
  }],
  ['broken JSON with salvageable fields uses regex salvage', () => {
    const r = P('{"narration": "雨停了", "dialogue": [{"who": "顾晚晴", "text": "走吧"}] "affectionDelta": 2 !!! }}}');
    assert.ok(['salvaged', 'repaired'].includes(r.source));
    assert.equal(r.narration, '雨停了');
    assert.equal(r.dialogue[0].text, '走吧');
    return r.narration;
  }],
  ['parseJsonLoose + repairJson basics', () => {
    assert.deepEqual(parseJsonLoose('```\n{"a":1}\n```').value, { a: 1 });
    assert.deepEqual(JSON.parse(repairJson('{"a":[1,2,')), { a: [1, 2] });
    assert.equal(parseJsonLoose('no json here').value, null);
    return 'ok';
  }],
];
