/** Story registry self-test: every registered story module is valid and linked to a registered heroine. */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { HEROINES, getHeroine } from '../src/data/heroines/index.js';
import { STORIES } from '../src/data/stories/index.js';
import { validateStory } from '../src/story/storySchema.js';
import { introsOf } from '../src/story/intros.js';
import { storyProgress, relationOf } from '../src/story/progress.js';
import { heroineUnlocks, overallCompletion } from '../src/story/gallery.js';
import { makeEngine, testConfig } from './helpers.mjs';

const cfg = testConfig();
const stages = cfg.affection.stages;

export default [
  ['every registered story is valid and its heroine is registered', () => {
    const problems = STORIES.map((s) => [s.id, validateStory(s, { getHeroine })]).filter(([, e]) => e.length);
    assert.deepEqual(problems, []);
    assert.equal(new Set(STORIES.map((s) => s.id)).size, STORIES.length, 'unique ids');
    for (const s of STORIES) assert.ok(getHeroine(s.heroineId), `${s.id} -> ${s.heroineId}`);
    return STORIES.map((s) => `${s.id}->${s.heroineId}`);
  }],
  ['one flagship story per heroine at launch (derived from the registries, not a constant)', () => {
    const per = new Map(HEROINES.map((h) => [h.id, STORIES.filter((s) => s.heroineId === h.id).length]));
    assert.ok([...per.values()].every((n) => n >= 1), JSON.stringify(Object.fromEntries(per)));
    assert.equal(STORIES.length, HEROINES.length);
    return Object.fromEntries(per);
  }],
  ['each story offers 2-3 preset roles, world notes and a tokenised prologue', () => {
    for (const s of STORIES) {
      assert.ok(s.roles.length >= 2 && s.roles.length <= 3, s.id);
      assert.ok(s.worldNotes.length >= 1, s.id);
      assert.ok(introsOf(s)[0].beats.some((b) => b.text?.includes('{{role}}')), `${s.id} prologue mentions the player's role`);
    }
    return STORIES.map((s) => s.roles.map((r) => r.id).join('|'));
  }],
  ['the validator catches broken story data', () => {
    const base = structuredClone(STORIES[0]);
    const cases = {
      orphan: { ...base, heroineId: 'nobody' },
      oneRole: { ...base, roles: [base.roles[0]] },
      reserved: { ...base, roles: [...base.roles.slice(0, 2), { id: 'custom', name: 'x', desc: 'y' }] },
      badScene: { ...base, intros: [{ ...base.intros[0], sceneTag: 'moon_base' }] },
      noTags: { ...base, tags: [] },
      badCover: { ...base, cover: 'javascript:alert(1)' },
      missing: { ...base, synopsis: '' },
    };
    const out = Object.fromEntries(Object.entries(cases).map(([k, v]) => [k, validateStory(v, { getHeroine })]));
    for (const [k, errs] of Object.entries(out)) assert.ok(errs.length > 0, k);
    return out;
  }],
  ['every story plays its prologue through the unchanged engine', () => {
    const { engine, save } = makeEngine();
    for (const s of STORIES) {
      const intro = engine.enter(save, s.heroineId, { storyId: s.id });
      assert.equal(intro.kind, 'prologue', s.id);
      assert.ok(intro.beats.filter((b) => b.type !== 'scene').length >= introsOf(s)[0].beats.length + 3);
    }
    return Object.keys(save.stories).length;
  }],
  ['shelf progress states, relation and gallery unlocks span story + character threads', async () => {
    const { engine, save } = makeEngine();
    const s = STORIES.find((x) => x.heroineId === 'su-tang');
    assert.equal(storyProgress(save, s, stages).state, 'new');
    engine.setIdentity(save, s.id, {});
    assert.equal(storyProgress(save, s, stages).state, 'setup');
    engine.enter(save, 'su-tang', { storyId: s.id });
    const p = storyProgress(save, s, stages);
    assert.equal(p.state, 'playing');
    assert.equal(p.label, '第1话 · 初识');
    assert.equal(save.heroines['su-tang'], undefined, 'story mode does not create a character thread');
    assert.deepEqual(heroineUnlocks(save, 'su-tang').unlocked, ['su-tang:opening'], 'story-thread unlocks count for the gallery');
    save.stories[s.id].affection = 45;
    engine.ensure(save, 'su-tang').affection = 10;
    const rel = relationOf(save, 'su-tang', stages);
    assert.equal(rel.affection, 45);
    assert.equal(rel.mode, 'story');
    assert.equal(overallCompletion(HEROINES, save, stages).got, 1);
    return p;
  }],
  ['story registration is a data-layer manifest: engine/UI never import individual story modules', () => {
    const manifest = readFileSync(new URL('../src/data/stories/index.js', import.meta.url), 'utf8');
    const files = readdirSync(new URL('../src/data/stories/', import.meta.url)).filter((f) => /^story-\d\d-.*\.js$/.test(f));
    assert.equal((manifest.match(/^import .* from '\.\/story-\d\d-[a-z-]+\.js';$/gm) || []).length, files.length);
    assert.equal(files.length, STORIES.length);
    for (const f of ['../src/story/engine.js', '../src/story/registry.js', '../src/ui/screens/home.js', '../src/ui/screens/storyDetail.js', '../src/ui/screens/story.js', '../src/main.js']) {
      const code = readFileSync(new URL(f, import.meta.url), 'utf8');
      assert.ok(!/story-\d\d-/.test(code), `${f} references a specific story module`);
      assert.ok(!/\b10\b.*(stor|heroine)|STORIES\.length\s*===?\s*\d/.test(code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), `${f} hard-codes a count`);
    }
    return files.length;
  }],
];
