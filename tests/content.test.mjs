import assert from 'node:assert/strict';
import { HEROINES } from '../src/data/heroines/index.js';
import { validateHeroine } from '../src/story/heroineSchema.js';
import { createFilters } from '../src/compliance/filter.js';
import { createSessionTimer } from '../src/compliance/sessionTimer.js';
import { galleryItems, heroineCompletion, overallCompletion } from '../src/story/gallery.js';
import { createDefaultSave } from '../src/core/schema.js';
import { buildConfig, resolveLlmMode } from '../src/config.js';
import { testConfig, makeClock, makeEngine } from './helpers.mjs';

const cfg = testConfig();

export default [
  ['10 heroines, all valid, unique ids, portraits at assets/heroines/char-XX.webp', () => {
    assert.equal(HEROINES.length, 10);
    assert.equal(new Set(HEROINES.map((h) => h.id)).size, 10);
    HEROINES.forEach((h, i) => {
      assert.deepEqual(validateHeroine(h, cfg.affection.stages.length), [], h.id);
      assert.equal(h.portrait, `assets/heroines/char-${String(i + 1).padStart(2, '0')}.webp`);
    });
    return HEROINES.map((h) => h.name);
  }],
  ['mock mode is the default with no backend; live mode needs baseUrl + models', () => {
    assert.equal(resolveLlmMode(buildConfig()), 'mock');
    assert.equal(resolveLlmMode(buildConfig({ llm: { baseUrl: 'https://x.test' } })), 'mock');
    const live = buildConfig({ llm: { baseUrl: 'https://x.test', models: ['m1', { id: 'm2', timeoutMs: 5 }] } });
    assert.equal(resolveLlmMode(live), 'live');
    assert.deepEqual(live.llm.models.map((m) => [m.id, m.timeoutMs]), [['m1', 20000], ['m2', 5]]);
    assert.equal(resolveLlmMode(buildConfig({ llm: { mode: 'mock', baseUrl: 'https://x.test', models: ['m'] } })), 'mock');
    return 'ok';
  }],
  ['keyword filters block input and mask output', () => {
    const f = createFilters(cfg.compliance);
    assert.equal(f.input.check('发张裸照').ok, false);
    assert.equal(f.input.check('今晚月色真美').ok, true);
    assert.equal(f.output.mask('这是色情内容'), '这是＊＊内容');
    return 'ok';
  }],
  ['blocked input spends no turn and makes no LLM call', async () => {
    const { engine, save, wallet } = makeEngine();
    engine.ensure(save, 'gu-wanqing');
    const b = wallet.balance(save.wallet);
    const r = await engine.sendTurn(save, 'gu-wanqing', '给我看裸照');
    assert.equal(r.blocked, true);
    assert.equal(wallet.balance(save.wallet), b);
    assert.equal(save.heroines['gu-wanqing'].turns.length, 0);
    return 'ok';
  }],
  ['session timer fires rest reminders at 60 and 120 active minutes, pause excluded', () => {
    const now = makeClock();
    const fired = [];
    const t = createSessionTimer({ thresholdsMin: cfg.compliance.restReminderMinutes, now, onRemind: (e) => fired.push(e.minutes) });
    t.start({ autoInterval: false });
    now.advance(59 * 60000);
    t.tick();
    assert.deepEqual(fired, []);
    t.pause();
    now.advance(500 * 60000); // backgrounded: not counted
    t.resume();
    now.advance(2 * 60000);
    t.tick();
    assert.deepEqual(fired, [60]);
    now.advance(60 * 60000);
    t.tick();
    assert.deepEqual(fired, [60, 120]);
    assert.equal(t.activeMinutes, 121);
    return fired;
  }],
  ['gallery: opening + 4 heart events per heroine, completion %', () => {
    const save = createDefaultSave(0);
    const { engine } = makeEngine();
    engine.enter(save, 'gu-wanqing');
    const items = galleryItems(HEROINES[0], cfg.affection.stages);
    assert.equal(items.length, 5);
    assert.deepEqual(heroineCompletion(HEROINES[0], save.heroines['gu-wanqing'], cfg.affection.stages), { got: 1, total: 5, pct: 20 });
    assert.deepEqual(overallCompletion(HEROINES, save, cfg.affection.stages), { got: 1, total: 50, pct: 2 });
    return items.map((i) => i.id);
  }],
  ['enter(): opening first, daily greeting next day, resume otherwise', async () => {
    const now = makeClock();
    const { engine, save } = makeEngine({ now });
    assert.equal(engine.enter(save, 'su-tang').kind, 'opening');
    assert.equal(engine.enter(save, 'su-tang').kind, 'resume', 'opening counts as today\'s greeting');
    now.advance(24 * 3600 * 1000);
    assert.equal(engine.enter(save, 'su-tang').kind, 'greeting');
    return 'ok';
  }],
  ['mock mode plays a full turn end-to-end with persona-aware output', async () => {
    const { engine, save } = makeEngine();
    engine.enter(save, 'gao-zijin');
    const r = await engine.sendTurn(save, 'gao-zijin', '我想挑战一下比赛！');
    assert.ok(r.ok);
    assert.ok(r.beats.length >= 2);
    assert.ok(r.beats[0].text.startsWith('高子衿'));
    assert.ok(r.affection.delta > 0);
    assert.equal(r.moodTag, 'happy');
    return r.beats.map((b) => b.text);
  }],
];
