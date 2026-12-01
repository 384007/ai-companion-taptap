import assert from 'node:assert/strict';
import { createSaveSystem, createMemoryStorage, migrate } from '../src/core/save.js';
import { SAVE_VERSION, MIGRATIONS, createDefaultSave } from '../src/core/schema.js';
import { makeEngine, makeClock } from './helpers.mjs';

const KEY = 'test.save';
const sys = (storage, now = makeClock()) =>
  createSaveSystem({ storage, key: KEY, version: SAVE_VERSION, migrations: MIGRATIONS, createDefault: () => createDefaultSave(now()), now });

const V1 = {
  version: 1,
  affection: { 'gu-wanqing': 45, 'su-tang': 12 },
  textSpeed: 'fast',
  history: { 'gu-wanqing': [{ role: 'user', text: '你好' }, { role: 'assistant', text: '你来了。' }] },
};

export default [
  ['v1 -> v2 -> v3 -> v4 -> v5 migration chain runs in order and persists', () => {
    const storage = createMemoryStorage({ [KEY]: JSON.stringify(V1) });
    const s = sys(storage);
    const data = s.load();
    assert.deepEqual(s.lastMigrationSteps, ['v1->v2', 'v2->v3', 'v3->v4', 'v4->v5']);
    assert.equal(data.version, 5);
    assert.equal(data.settings.textSpeed, 'fast');
    assert.equal(data.heroines['gu-wanqing'].affection, 45);
    assert.equal(data.heroines['gu-wanqing'].turns[0].role, 'player');
    assert.equal(data.heroines['gu-wanqing'].turns[1].role, 'heroine');
    assert.equal(data.heroines['su-tang'].stageIndex, -1);
    assert.ok(Array.isArray(data.heroines['su-tang'].bible.openHooks));
    assert.equal(JSON.parse(storage.getItem(KEY)).version, 5, 'migrated save written back');
    return s.lastMigrationSteps;
  }],
  ['v2 save migrates through v3 and v4 to v5', () => {
    const v2 = { version: 2, settings: { textSpeed: 'slow' }, wallet: { free: 3, bonus: 7, lastGrantDay: '2026-11-29' }, heroines: { 'bai-yu': { affection: 81, turns: [], episodeIndex: 4 } } };
    const { data, steps } = migrate(v2, SAVE_VERSION, MIGRATIONS);
    assert.deepEqual(steps, ['v2->v3', 'v3->v4', 'v4->v5']);
    assert.equal(data.wallet.bonus, 7);
    assert.equal(data.wallet.adsToday, 0);
    assert.equal(data.heroines['bai-yu'].episode.index, 4);
    return steps;
  }],
  ['current-version save loads untouched (no steps)', () => {
    const cur = createDefaultSave(1);
    const storage = createMemoryStorage({ [KEY]: JSON.stringify(cur) });
    const s = sys(storage);
    assert.deepEqual(s.load(), cur);
    assert.deepEqual(s.lastMigrationSteps, []);
    return 'ok';
  }],
  ['corrupt JSON is backed up and replaced by a fresh default', () => {
    const storage = createMemoryStorage({ [KEY]: '{not json' });
    const data = sys(storage).load();
    assert.equal(data.version, SAVE_VERSION);
    const backup = storage.keys().find((k) => k.startsWith(`${KEY}.corrupt.`));
    assert.ok(backup);
    assert.equal(storage.getItem(backup), '{not json');
    return 'ok';
  }],
  ['save from a newer build is not destroyed (backed up, default returned)', () => {
    const storage = createMemoryStorage({ [KEY]: JSON.stringify({ version: 99 }) });
    const data = sys(storage).load();
    assert.equal(data.version, SAVE_VERSION);
    assert.ok(storage.keys().some((k) => k.startsWith(`${KEY}.corrupt.`)));
    return 'ok';
  }],
  ['write -> load round trip', () => {
    const storage = createMemoryStorage();
    const s = sys(storage);
    const d = s.load();
    d.wallet.bonus = 42;
    s.write(d);
    assert.equal(s.load().wallet.bonus, 42);
    return 42;
  }],
  ['engine finalises a migrated heroine: stage recomputed, passed heart events unlocked silently', () => {
    const { data } = migrate(V1, SAVE_VERSION, MIGRATIONS);
    const { engine } = makeEngine();
    const hs = engine.ensure(data, 'gu-wanqing');
    assert.equal(hs.stageIndex, 2); // 45 -> 心动
    assert.ok(hs.unlocked.includes('gu-wanqing:h1'));
    assert.ok(hs.unlocked.includes('gu-wanqing:h2'));
    assert.ok(!hs.unlocked.includes('gu-wanqing:h3'));
    assert.ok(hs.unlocked.includes('gu-wanqing:opening'));
    assert.equal(hs.episode.title, '维港夜色');
    return hs.unlocked;
  }],
];
