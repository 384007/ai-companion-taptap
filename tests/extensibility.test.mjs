/**
 * Proves "adding a heroine = one data module + images, zero engine changes":
 * an 11th heroine defined purely as data runs through validator, mock LLM, prompt builder,
 * affection, heart events, episodes and gallery using the unchanged engine.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { n, h } from '../src/data/beats.js';
import { HEROINES, getHeroine } from '../src/data/heroines/index.js';
import { validateHeroine } from '../src/story/heroineSchema.js';
import { createStoryEngine } from '../src/story/engine.js';
import { createWallet } from '../src/economy/wallet.js';
import { createFilters } from '../src/compliance/filter.js';
import { createLLM } from '../src/llm/index.js';
import { createDefaultSave } from '../src/core/schema.js';
import { galleryItems, heroineCompletion } from '../src/story/gallery.js';
import { testConfig, makeClock } from './helpers.mjs';

const ev = (stage, title) => ({ id: `h${stage}`, stage, title, sceneTag: 'seaside', image: 'assets/heroines/char-11-h' + stage + '.webp', beats: [n('海风吹过。'), h(`${title}。`)] });

const NEW_HEROINE = {
  id: 'xia-qingyu', no: 11, name: '夏晴雨', pinyin: 'Xia Qingyu', age: 28, job: '帆船教练', city: '厦门',
  tagline: '她教你看风向，也教你等风来。', personality: ['开朗', '自由'], summary: '帆船俱乐部教练。', background: '海边长大。',
  theme: { from: '#13303f', to: '#7fb3c9', accent: '#d7eef5' }, portrait: 'assets/heroines/char-11.webp',
  voice: { style: '轻快', habits: ['看天'], catchphrases: ['等风来。'], addressPlayer: '你' },
  likes: ['海'], dislikes: ['爽约'], affectionHints: { likes: ['海', '帆船'], dislikes: ['爽约'] },
  goal: '环岛航行。', secret: '她怕深海。', personaCard: '你是夏晴雨。', mannerisms: ['眯眼看了看海面'],
  scenes: ['seaside', 'city_night'],
  opening: { title: '码头', sceneTag: 'seaside', beats: [n('码头的风很大。'), h('新学员？'), h('先学会看风。')] },
  firstEpisode: { title: '第一课', goal: '学会升帆', hook: '她的手机里有一张旧船票。' },
  episodeSeeds: [{ title: '逆风', goal: '一起出海', hook: '天气预报变了。' }],
  heartEvents: [ev(1, '第一次出海'), ev(2, '暴风雨'), ev(3, '深海'), ev(4, '环岛')],
  dailyGreetings: ['早。', '来啦。', '今天风很好。', '等你很久了。', '欢迎回来。'],
  mockLines: { happy: ['好耶！'], shy: ['……'], annoyed: ['哼。'], thoughtful: ['嗯……'], neutral: ['你说。'] },
};

export default [
  ['a new heroine defined only as data passes the validator', () => {
    assert.deepEqual(validateHeroine(NEW_HEROINE), []);
    return 'valid';
  }],
  ['the unchanged engine plays her: opening, turns, heart event, episode roll, gallery', async () => {
    const cfg = testConfig({ story: { episodeLength: 3 } });
    const registry = new Map([...HEROINES, NEW_HEROINE].map((x) => [x.id, x]));
    const now = makeClock();
    const engine = createStoryEngine({ cfg, llm: createLLM(cfg, { mockLatencyMs: 0 }), wallet: createWallet(cfg.economy, { now }), filters: createFilters(cfg.compliance), getHeroine: (id) => registry.get(id), now });
    const save = createDefaultSave(now());
    assert.equal(engine.enter(save, NEW_HEROINE.id).kind, 'opening');
    const hs = save.heroines[NEW_HEROINE.id];
    hs.affection = 19;
    const r1 = await engine.sendTurn(save, NEW_HEROINE.id, '我们去看海吧，我想学帆船');
    assert.ok(r1.ok && r1.beats[0].text.startsWith('夏晴雨'));
    assert.equal(r1.heartEvents[0]?.title, '第一次出海');
    await engine.sendTurn(save, NEW_HEROINE.id, '今天的风向怎么样？');
    const r3 = await engine.sendTurn(save, NEW_HEROINE.id, '下次我们一起出海');
    assert.equal(r3.episode.opened.title, '逆风');
    assert.equal(galleryItems(NEW_HEROINE, cfg.affection.stages).length, 5);
    assert.deepEqual(heroineCompletion(NEW_HEROINE, hs, cfg.affection.stages), { got: 2, total: 5, pct: 40 });
    return { affection: hs.affection, episode: hs.episode.index };
  }],
  ['registration is a data-layer manifest: engine/UI never import individual heroine modules', () => {
    const manifest = readFileSync(new URL('../src/data/heroines/index.js', import.meta.url), 'utf8');
    assert.equal((manifest.match(/^import .* from '\.\/char-\d\d-[a-z-]+\.js';$/gm) || []).length, HEROINES.length);
    for (const f of ['../src/story/engine.js', '../src/ui/screens/story.js', '../src/ui/screens/select.js', '../src/main.js']) {
      const code = readFileSync(new URL(f, import.meta.url), 'utf8');
      assert.ok(!/char-\d\d-/.test(code), `${f} references a specific heroine module`);
    }
    assert.equal(getHeroine('xia-qingyu'), null, 'test heroine is not leaked into the shipped registry');
    return 'ok';
  }],
];
