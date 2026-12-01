/**
 * Supplement 3 — media library and many stories per heroine.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { HEROINES, getHeroine } from '../src/data/heroines/index.js';
import { STORIES } from '../src/data/stories/index.js';
import { SCENES } from '../src/data/scenes.js';
import { sampleLibrary } from '../src/data/mediaSamples.js';
import { normalizeLibrary, validateMediaEntry, unlockContext, isMediaUnlocked, isMediaAvailable, pickSceneMedia, pickGreetingVideo, mediaCompletion, markSeen, mediaRequirement, parseUnlock, createMediaLibrary } from '../src/story/media.js';
import { shelfGroups, shelfFilters, seasonLabel } from '../src/story/shelf.js';
import { validateStory } from '../src/story/storySchema.js';
import { createRegistry } from '../src/story/registry.js';
import { galleryItems } from '../src/story/gallery.js';
import { createMockBackend } from '../src/net/mockBackend.js';
import { createHttpBackend } from '../src/net/httpBackend.js';
import { createDefaultSave } from '../src/core/schema.js';
import { makeEngine, scriptedLLM, testConfig, fakeFetch, makeClock, DAY } from './helpers.mjs';

const cfg = testConfig({ surprise: { chance: 0, cooldownTurns: 6 } });
const stages = cfg.affection.stages;
const SU = getHeroine('su-tang');
const MOODS = ['neutral', 'happy', 'shy', 'thoughtful', 'sad'];

/** Pure-data production-size fixture: `photos` photos over her scenes + videos, all unlock kinds. */
function bigLibrary(h, { photos = 120, videos = 8 } = {}) {
  const scenes = [...new Set([h.opening.sceneTag, ...h.scenes])];
  const unlocks = ['free', 'stage:1', 'stage:2', 'stage:3', 'stage:4', 'gallery', 'heart-event:h1', 'heart-event:h2', 'ending:shop-for-you'];
  const ph = Array.from({ length: photos }, (_, i) => ({ id: `${h.id}-ph-${i}`, kind: 'photo', url: `https://cdn.example.test/${h.id}/p${i}.webp`, scene: scenes[i % scenes.length], mood: MOODS[i % MOODS.length], unlock: unlocks[i % unlocks.length] }));
  const vi = Array.from({ length: videos }, (_, i) => ({ id: `${h.id}-vi-${i}`, kind: 'video', url: `https://cdn.example.test/${h.id}/v${i}.mp4`, scene: scenes[i % scenes.length], mood: 'happy', unlock: i % 2 ? 'stage:2' : 'free', ...(i < 2 ? { use: 'greeting' } : {}) }));
  return { photos: ph, videos: vi };
}

export default [
  // ---------- library loading ----------
  ['a 120+ entry library for one heroine loads, validates and dedupes without any assumed count', () => {
    const raw = bigLibrary(SU, { photos: 137, videos: 9 });
    const lib = normalizeLibrary(raw, { photos: [{ ...raw.photos[0], mood: 'sad' }, { id: 'bad id', kind: 'photo', url: 'http://x', scene: '' }] });
    assert.equal(lib.photos.length, 137, 'later source wins per id, no duplicate');
    assert.equal(lib.videos.length, 9);
    assert.equal(lib.size, 146);
    assert.equal(lib.byId.get(raw.photos[0].id).mood, 'sad');
    assert.equal(lib.rejected.length, 1);
    assert.ok(lib.rejected[0].errors.length >= 2);
    return { size: lib.size, rejected: lib.rejected[0].errors };
  }],
  ['entry validation: kind, url, scene, unlock forms', () => {
    const ok = { id: 'a1', kind: 'photo', url: 'https://cdn.test/a.webp', scene: 'seaside', unlock: 'free' };
    assert.deepEqual(validateMediaEntry(ok), []);
    assert.deepEqual(validateMediaEntry({ ...ok, url: 'assets/x.webp', unlock: 'stage:3' }), []);
    assert.deepEqual(validateMediaEntry({ ...ok, unlock: 'heart-event', ref: 'h2' }), []);
    for (const bad of [{ kind: 'gif' }, { url: 'javascript:alert(1)' }, { scene: '' }, { unlock: 'paid' }, { unlock: 'stage:x' }, { unlock: 'ending' }]) assert.ok(validateMediaEntry({ ...ok, ...bad }).length, JSON.stringify(bad));
    assert.deepEqual(parseUnlock({ unlock: 'heart-event:h3' }), { kind: 'heart-event', arg: 'h3' });
    assert.deepEqual(parseUnlock({}), { kind: 'free', arg: null });
    return 'ok';
  }],
  ['lazy library: registry entries now, endpoint fetched once on first load, offline keeps what exists', async () => {
    let calls = 0;
    const remote = bigLibrary(SU, { photos: 101, videos: 3 });
    const backend = { fetchMedia: async (id) => (calls++, id === 'su-tang' ? remote : null) };
    const heroine = { ...SU, photos: [{ id: 'reg-1', kind: 'photo', url: 'https://cdn.test/r.webp', scene: 'flower_cafe', unlock: 'free' }] };
    const media = createMediaLibrary({ backend, getHeroine: (id) => (id === 'su-tang' ? heroine : getHeroine(id)) });
    assert.equal(media.get('su-tang').size, 1, 'before load: registry entries only');
    assert.equal(media.loaded('su-tang'), false);
    const [a, b] = await Promise.all([media.load('su-tang'), media.load('su-tang')]);
    assert.equal(calls, 1, 'concurrent loads share one request');
    assert.equal(a, b);
    assert.equal(a.size, 105);
    await media.load('su-tang');
    assert.equal(calls, 1, 'cached');
    assert.equal(media.get('su-tang'), a, 'memoised');
    const off = createMediaLibrary({ backend: { fetchMedia: async () => { throw Object.assign(new Error('down'), { offline: true }); } }, getHeroine });
    assert.equal((await off.load('bai-yu')).size, 0);
    assert.equal(off.loaded('bai-yu'), false, 'retried next time');
    return a.size;
  }],
  ['http + mock backends serve the media endpoint', async () => {
    const fetchImpl = fakeFetch((url) => (url.includes('/su-tang/') ? { status: 200, body: { photos: [{ id: 'x' }], videos: [] } } : { status: 404 }));
    const http = createHttpBackend({ baseUrl: 'https://gw.test', getPlayerId: () => 'p', fetchImpl });
    assert.deepEqual(await http.fetchMedia('su-tang'), { photos: [{ id: 'x' }], videos: [] });
    assert.equal(fetchImpl.calls[0].url, 'https://gw.test/v1/heroines/su-tang/media');
    assert.equal(fetchImpl.calls[0].headers['X-Player-Id'], 'p');
    assert.equal(await http.fetchMedia('bai-yu'), null, '404 = no library');
    const mock = createMockBackend({ mediaFor: (id) => sampleLibrary(getHeroine(id), STORIES) });
    assert.ok((await mock.fetchMedia('su-tang')).photos.length > 0);
    return fetchImpl.calls.length;
  }],

  // ---------- unlock filtering ----------
  ['unlock filtering: free, stage:N, heart-event, ending, gallery (discovered in play)', () => {
    const lib = normalizeLibrary(bigLibrary(SU, { photos: 45, videos: 0 }));
    const save = createDefaultSave(0);
    const { engine } = makeEngine({ cfg });
    engine.ensure(save, 'su-tang', { storyId: 'sugar-and-flowers' });
    const count = () => {
      const ctx = unlockContext(save, 'su-tang', stages);
      return Object.fromEntries(['free', 'stage', 'heart-event', 'ending', 'gallery'].map((k) => [k, lib.photos.filter((e) => parseUnlock(e).kind === k && isMediaUnlocked(e, ctx)).length]));
    };
    const start = count();
    assert.deepEqual(start, { free: 5, stage: 0, 'heart-event': 0, ending: 0, gallery: 0 });
    const hs = save.stories['sugar-and-flowers'];
    hs.affection = 45; // stage 2 (心动)
    hs.unlocked.push('su-tang:h1');
    hs.pending = [{ source: 'heart', id: 'h2' }];
    hs.unlocked.push('su-tang:h2'); // reached but its choice is still pending -> not yet unlocked
    const mid = count();
    assert.deepEqual(mid, { free: 5, stage: 10, 'heart-event': 5, ending: 0, gallery: 0 });
    hs.pending = [];
    hs.endings.push({ id: 'shop-for-you' });
    markSeen(save, 'su-tang', lib.photos.find((e) => e.unlock === 'gallery').id);
    assert.deepEqual(count(), { free: 5, stage: 10, 'heart-event': 10, ending: 5, gallery: 1 });
    const g = lib.photos.find((e) => e.unlock === 'gallery' && !save.media['su-tang'].seen.includes(e.id));
    assert.equal(isMediaUnlocked(g, unlockContext(save, 'su-tang', stages)), false);
    assert.equal(isMediaAvailable(g, unlockContext(save, 'su-tang', stages)), true, 'undiscovered gallery entries can appear in scenes');
    const c = mediaCompletion(lib, unlockContext(save, 'su-tang', stages));
    assert.deepEqual([c.got, c.total], [31, 45]);
    assert.equal(mediaRequirement({ unlock: 'stage:3' }, { stages, heroine: SU }), '好感达到「暧昧」');
    assert.equal(mediaRequirement({ unlock: 'heart-event', ref: 'h4' }, { stages, heroine: SU }), '心动事件「只为你开的店」');
    return [start, mid];
  }],
  ['stage unlocks follow the best relationship across story and character threads (and the peak stage)', () => {
    const save = createDefaultSave(0);
    const { engine } = makeEngine({ cfg });
    engine.ensure(save, 'su-tang').affection = 65;
    assert.equal(unlockContext(save, 'su-tang', stages).stage, 3);
    const hs = engine.ensure(save, 'su-tang', { storyId: 'sugar-and-flowers' });
    hs.peakStage = 4;
    assert.equal(unlockContext(save, 'su-tang', stages).stage, 4, 'a stage once reached stays unlocked after a drop');
    return 'ok';
  }],

  // ---------- scene-tag selection + fallback ----------
  ['scene selection: tag required, mood preferred, deterministic; no match -> null (portrait fallback)', () => {
    const lib = normalizeLibrary(bigLibrary(SU, { photos: 120 }));
    const ctx = unlockContext(createDefaultSave(0), 'su-tang', stages);
    const a = pickSceneMedia(lib, { sceneTag: 'flower_cafe', mood: 'neutral', ctx, seed: 's1' });
    assert.equal(a.scene, 'flower_cafe');
    assert.ok(isMediaAvailable(a, ctx));
    assert.deepEqual(pickSceneMedia(lib, { sceneTag: 'flower_cafe', mood: 'neutral', ctx, seed: 's1' }), a, 'deterministic');
    const shy = pickSceneMedia(lib, { sceneTag: 'flower_cafe', mood: 'shy', ctx, seed: 's1' });
    if (shy) assert.equal(shy.scene, 'flower_cafe');
    const moodless = pickSceneMedia(lib, { sceneTag: 'flower_cafe', mood: 'no-such-mood', ctx, seed: 's2' });
    assert.equal(moodless.scene, 'flower_cafe', 'falls back to any mood for the tag');
    assert.equal(pickSceneMedia(lib, { sceneTag: 'hk_rooftop', mood: 'happy', ctx }), null, 'tag missing in her library');
    assert.equal(pickSceneMedia(normalizeLibrary(), { sceneTag: 'flower_cafe', ctx }), null, 'empty library');
    const locked = normalizeLibrary({ photos: [{ id: 'l1', kind: 'photo', url: 'https://c.test/l.webp', scene: 'seaside', unlock: 'stage:4' }] });
    assert.equal(pickSceneMedia(locked, { sceneTag: 'seaside', ctx }), null, 'locked entries never appear');
    const v = pickGreetingVideo(lib, { sceneTag: 'flower_cafe', ctx, seed: 'd' });
    assert.ok(v && v.kind === 'video' && v.use === 'greeting');
    return [a.id, moodless.id, v.id];
  }],
  ['engine: replies carry the library photo for scene + mood, collecting gallery entries; portrait fallback is null', async () => {
    const lib = normalizeLibrary(bigLibrary(SU, { photos: 120 }));
    const llm = scriptedLLM({ turn: JSON.stringify({ narration: 'n', dialogue: [], affectionDelta: 1, sceneTag: 'flower_cafe', moodTag: 'happy' }), summary: '{}', seed: '{}' });
    const { engine, save } = makeEngine({ cfg, llm, getMedia: () => lib });
    engine.enter(save, 'su-tang', { storyId: 'sugar-and-flowers' });
    const seen = new Set();
    for (let i = 0; i < 8; i++) {
      const r = await engine.sendTurn(save, 'su-tang', `今天的花真好看${i}`, { storyId: 'sugar-and-flowers' });
      if (!r.ok) {
        assert.equal(r.error, 'CHOICE_PENDING'); // her heart event at 20 blocks free chat
        await engine.choose(save, 'su-tang', r.choice.options[0].id, { storyId: 'sugar-and-flowers' });
        continue;
      }
      assert.equal(r.media.scene, 'flower_cafe');
      seen.add(r.media.id);
    }
    assert.ok(save.media['su-tang'].seen.length >= 1);
    const none = makeEngine({ cfg, llm, getMedia: () => lib });
    const out = await none.engine.sendTurn(none.save, 'su-tang', '去天台吧', {});
    assert.ok(out.media === null || out.media.scene === 'flower_cafe');
    const noLib = makeEngine({ cfg, llm });
    assert.equal((await noLib.engine.sendTurn(noLib.save, 'su-tang', '你好')).media, null, 'no library -> portrait');
    return [...seen].length;
  }],
  ['heart events reference specific library ids; the gallery tile resolves them; greeting can use a video', async () => {
    for (const h of HEROINES) for (const ev of h.heartEvents) assert.equal(ev.media, `${h.id}-${ev.id}`, `${h.id}/${ev.id}`);
    const lib = normalizeLibrary(sampleLibrary(SU, STORIES));
    const llm = scriptedLLM({ turn: JSON.stringify({ narration: 'n', dialogue: [], affectionDelta: 5 }), summary: '{}', seed: '{}' });
    const now = makeClock();
    const { engine, save } = makeEngine({ cfg, llm, now, getMedia: () => lib });
    engine.enter(save, 'su-tang', { storyId: 'sugar-and-flowers' });
    const hs = save.stories['sugar-and-flowers'];
    hs.affection = 18;
    hs.daily.firstChatDone = true;
    const r = await engine.sendTurn(save, 'su-tang', '谢谢你的花', { storyId: 'sugar-and-flowers' });
    assert.equal(r.heartEvents[0].mediaEntry.id, 'su-tang-h1');
    const items = galleryItems(SU, stages, (id) => lib.byId.get(id));
    assert.equal(items.find((i) => i.id === 'su-tang:h1').image, lib.byId.get('su-tang-h1').url);
    assert.equal(galleryItems(SU, stages).find((i) => i.id === 'su-tang:h1').image, SU.portrait, 'no library -> portrait');
    now.advance(DAY);
    const g = engine.enter(save, 'su-tang', { storyId: 'sugar-and-flowers' });
    assert.equal(g.kind, 'greeting');
    assert.equal(g.video.kind, 'video');
    assert.equal(g.video.id, 'su-tang-v-greeting');
    return g.video.id;
  }],
  ['mock mode ships a small sample library per heroine; every entry valid; bundle ships only portrait + avatar', () => {
    const out = {};
    for (const h of HEROINES) {
      const lib = normalizeLibrary(sampleLibrary(h, STORIES));
      assert.equal(lib.rejected.length, 0, h.id);
      assert.ok(lib.photos.some((e) => e.scene === h.opening.sceneTag && e.unlock === 'free'), `${h.id} opening photo`);
      for (const ev of h.heartEvents) assert.ok(lib.byId.has(ev.media), `${h.id} ${ev.media}`);
      assert.ok(lib.videos.some((v) => v.use === 'greeting'));
      for (const e of lib.photos) assert.ok(SCENES[e.scene]);
      out[h.id] = lib.size;
      assert.match(h.avatar, /^assets\/heroines\/char-\d\d-avatar\.webp$/);
    }
    // heroine modules reference no bundled asset other than portrait + avatar
    const dir = new URL('../src/data/heroines/', import.meta.url);
    for (const f of readdirSync(dir).filter((x) => x.startsWith('char-'))) {
      const paths = [...readFileSync(new URL(f, dir), 'utf8').matchAll(/'(assets\/[^']+)'/g)].map((m) => m[1]);
      assert.equal(paths.length, 2, `${f}: ${paths}`);
      assert.ok(!/photos:|videos:/.test(readFileSync(new URL(f, dir), 'utf8')), `${f} must not bundle a library`);
    }
    return out;
  }],

  // ---------- many stories per heroine ----------
  ['shelf grouping: one heroine with 7 stories (seasons) groups, sorts and filters cleanly', () => {
    const base = STORIES.find((s) => s.heroineId === 'su-tang');
    const extra = Array.from({ length: 6 }, (_, i) => ({ ...structuredClone(base), id: `sugar-s${i + 2}`, no: 8 + i + 1, season: `第${['二', '三', '四', '五', '六', '七'][i]}季`, title: `糖与花 · ${i + 2}` }));
    for (const s of extra) assert.deepEqual(validateStory(s, { getHeroine, stages }), [], s.id);
    const reg = createRegistry({ heroines: HEROINES, stories: [...STORIES, ...extra.reverse()], stages });
    const groups = shelfGroups(reg.stories(), reg.heroines());
    assert.equal(groups.length, HEROINES.length, 'one group per heroine with stories');
    const su = groups.find((g) => g.heroine.id === 'su-tang');
    assert.equal(su.stories.length, 7);
    assert.deepEqual(su.stories.map((s) => s.id), ['sugar-and-flowers', 'sugar-s2', 'sugar-s3', 'sugar-s4', 'sugar-s5', 'sugar-s6', 'sugar-s7']);
    assert.deepEqual(groups.map((g) => g.heroine.id), reg.heroines().map((h) => h.id), 'heroine order');
    const only = shelfGroups(reg.stories(), reg.heroines(), { heroineId: 'su-tang' });
    assert.deepEqual(only.map((g) => [g.heroine.id, g.stories.length]), [['su-tang', 7]]);
    const filters = shelfFilters(reg.stories(), reg.heroines());
    assert.equal(filters.find((f) => f.id === 'su-tang').count, 7);
    assert.equal(filters.reduce((n, f) => n + f.count, 0), reg.stories().length);
    assert.equal(reg.storyForHeroine('su-tang').id, 'sugar-and-flowers');
    assert.equal(seasonLabel(su.stories[3]), '第四季');
    assert.equal(seasonLabel({ season: '第一季', version: 'v2' }), '第一季 · v2');
    assert.deepEqual(shelfGroups(reg.stories(), reg.heroines(), { heroineId: 'nobody' }), []);
    return filters.map((f) => f.count);
  }],
  ['stories carry a season label; the validator bounds it', () => {
    for (const s of STORIES) assert.equal(typeof s.season, 'string', s.id);
    const s = structuredClone(STORIES[0]);
    assert.ok(validateStory({ ...s, season: '' }, { getHeroine }).some((e) => e.includes('season')));
    assert.ok(validateStory({ ...s, version: 'x'.repeat(17) }, { getHeroine }).some((e) => e.includes('version')));
    return STORIES.map((x) => x.season);
  }],
  ['UI/engine source never hard-codes a media or story count', () => {
    const files = ['../src/story/media.js', '../src/story/shelf.js', '../src/ui/screens/gallery.js', '../src/ui/screens/home.js', '../src/data/mediaSamples.js'];
    for (const f of files) {
      const code = readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      assert.ok(!/(photos|videos|stories)\.length\s*[=<>!]==?\s*\d{2,}/.test(code), f);
    }
    return files.length;
  }],
];
