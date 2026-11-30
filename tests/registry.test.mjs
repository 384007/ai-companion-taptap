/** Remote heroine/story registry: merge rules, caching, backend fetch, zero-package-change additions. */
import assert from 'node:assert/strict';
import { HEROINES, getHeroine } from '../src/data/heroines/index.js';
import { STORIES } from '../src/data/stories/index.js';
import { mergeHeroines, deriveStory } from '../src/story/registry.js';
import { introsOf } from '../src/story/intros.js';
import { createMemoryStorage } from '../src/core/save.js';
import { createMockBackend } from '../src/net/mockBackend.js';
import { createHttpBackend } from '../src/net/httpBackend.js';
import { bundledRegistry, fakeFetch, makeEngine } from './helpers.mjs';

const json = (x) => JSON.parse(JSON.stringify(x)); // remote data arrives as JSON
const BASE = 'https://gateway.example.test';

/** An entirely new heroine as the server would send her (no package changes). */
function remoteHeroine(over = {}) {
  const base = json(getHeroine('su-tang'));
  return { ...base, id: 'he-wanxing', no: 11, name: '何晚星', pinyin: 'He Wanxing', portrait: 'https://cdn.example.test/heroines/he-wanxing.webp', tagline: '天文馆的讲解员，把星星讲给你听。', ...over };
}

export default [
  ['without a remote payload the registry is exactly the bundled content', () => {
    const r = bundledRegistry();
    assert.deepEqual(r.heroines().map((h) => h.id), HEROINES.map((h) => h.id));
    assert.deepEqual(r.stories().map((s) => s.id).sort(), STORIES.map((s) => s.id).sort());
    assert.equal(r.version, 'bundled');
    assert.equal(r.lastReport.stories.derived.length, 0, 'every bundled heroine ships a story');
    return r.stories().map((s) => s.id);
  }],
  ['remote wins per id; the bundled portrait stays as the fallback', () => {
    const r = bundledRegistry();
    const remote = { ...json(getHeroine('gu-wanqing')), tagline: '远程更新的标语', portrait: 'https://cdn.example.test/gu.webp' };
    const report = r.applyRemote({ version: 'v7', heroines: [remote] });
    const h = r.getHeroine('gu-wanqing');
    assert.deepEqual(report.heroines, { added: [], replaced: ['gu-wanqing'], rejected: [] });
    assert.equal(h.tagline, '远程更新的标语');
    assert.equal(h.portrait, 'https://cdn.example.test/gu.webp');
    assert.equal(h.portraitFallback, 'assets/heroines/char-01.webp');
    assert.equal(r.heroines().length, HEROINES.length, 'replaced, not duplicated');
    assert.equal(r.version, 'v7');
    return { tagline: h.tagline, fallback: h.portraitFallback };
  }],
  ['invalid remote entries are rejected and the bundled version stays', () => {
    const r = bundledRegistry();
    const broken = { ...json(getHeroine('bai-yu')), heartEvents: [], age: 16 };
    const unsafe = remoteHeroine({ id: 'x-unsafe', portrait: 'javascript:alert(1)' });
    const report = r.applyRemote({ version: 'v8', heroines: [broken, unsafe] });
    assert.deepEqual(report.heroines.rejected.map((x) => x.id), ['bai-yu', 'x-unsafe']);
    assert.ok(report.heroines.rejected[0].errors.includes('all characters must be adults'));
    assert.equal(r.getHeroine('bai-yu').age, getHeroine('bai-yu').age);
    assert.equal(r.getHeroine('x-unsafe'), null);
    return report.heroines.rejected.map((x) => x.errors.length);
  }],
  ['a heroine added server-side appears with her story, zero package changes', () => {
    const r = bundledRegistry();
    const report = r.applyRemote({ version: 'v9', heroines: [remoteHeroine()] });
    assert.deepEqual(report.heroines.added, ['he-wanxing']);
    assert.equal(r.heroines().at(-1).id, 'he-wanxing', 'sorted by no');
    const story = r.storyForHeroine('he-wanxing');
    assert.ok(story, 'shelf gets a story for her');
    assert.equal(story.derived, true);
    assert.deepEqual(report.stories.derived, [story.id]);
    assert.equal(r.stories().length, STORIES.length + 1);
    // and the unchanged engine plays it end to end
    const { engine, save } = makeEngine({ registry: r });
    assert.equal(engine.enter(save, 'he-wanxing', { storyId: story.id }).kind, 'prologue');
    return story;
  }],
  ['remote stories (list or embedded in the heroine) are validated against the merged heroines', () => {
    const r = bundledRegistry();
    const listed = { ...json(STORIES[0]), id: 'harbour-lights-2', title: '维港不夜城·续' };
    const orphan = { ...json(STORIES[0]), id: 'orphan', heroineId: 'nobody' };
    const embedded = remoteHeroine({ story: { id: 'stargazing', title: '星空下的讲解员', hook: '她说每颗星都有名字。', synopsis: '天文馆的夜场。', tags: ['治愈'], worldNotes: ['天文馆。'], roles: [{ id: 'a', name: '游客', desc: '来看星星。' }, { id: 'b', name: '志愿者', desc: '新来帮忙。' }], prologue: { sceneTag: 'city_night', beats: [{ type: 'narration', text: '夜场开始了。' }] } } });
    const report = r.applyRemote({ version: 'v10', heroines: [embedded], stories: [listed, orphan] });
    assert.deepEqual(report.stories.added.sort(), ['harbour-lights-2', 'stargazing']);
    assert.deepEqual(report.stories.rejected.map((x) => x.id), ['orphan']);
    assert.equal(r.getStory('stargazing').heroineId, 'he-wanxing');
    assert.equal(r.storyForHeroine('gu-wanqing').id, 'harbour-lights', 'flagship stays first');
    assert.deepEqual(r.storiesForHeroine('gu-wanqing').map((s) => s.id), ['harbour-lights', 'harbour-lights-2']);
    assert.equal(report.stories.derived.length, 0);
    return report.stories;
  }],
  ['the last remote payload is cached and re-applied at the next (offline) boot', () => {
    const storage = createMemoryStorage();
    const a = bundledRegistry({ storage, cacheKey: 'reg' });
    a.applyRemote({ version: 'v11', heroines: [remoteHeroine()], fetchedAt: 5 });
    const b = bundledRegistry({ storage, cacheKey: 'reg' });
    assert.equal(b.getHeroine('he-wanxing'), null, 'fresh instance starts bundled');
    b.loadCache();
    assert.equal(b.getHeroine('he-wanxing').name, '何晚星');
    assert.equal(b.version, 'v11');
    return b.version;
  }],
  ['sync() through the mock backend merges; an offline backend keeps the current registry', async () => {
    const backend = createMockBackend({ version: 'mock-2', remoteHeroines: [remoteHeroine()] });
    const r = bundledRegistry();
    const ok = await r.sync(backend);
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.report.heroines.added, ['he-wanxing']);
    backend.setOffline(true);
    const off = await r.sync(backend);
    assert.equal(off.ok, false);
    assert.equal(off.offline, true);
    assert.ok(r.getHeroine('he-wanxing'), 'kept');
    return { ok: ok.ok, off: off.ok };
  }],
  ['http backend: GET {base}/v1/heroines with X-Player-Id and the gateway token', async () => {
    const fetchImpl = fakeFetch(() => ({ status: 200, body: { version: 'srv-3', heroines: [] } }));
    const b = createHttpBackend({ baseUrl: `${BASE}/v1/`, token: 'tok', getPlayerId: () => 'p-1', fetchImpl });
    const v = await b.fetchRegistry();
    assert.equal(v.version, 'srv-3');
    assert.equal(fetchImpl.calls[0].url, `${BASE}/v1/heroines`);
    assert.equal(fetchImpl.calls[0].headers['X-Player-Id'], 'p-1');
    assert.equal(fetchImpl.calls[0].headers.Authorization, 'Bearer tok');
    const bad = createHttpBackend({ baseUrl: BASE, getPlayerId: () => 'p', fetchImpl: fakeFetch(() => ({ status: 200, body: { nope: 1 } })) });
    await assert.rejects(bad.fetchRegistry(), /malformed/);
    return fetchImpl.calls[0].url;
  }],
  ['mergeHeroines/deriveStory are pure and keep heroine order by no', () => {
    const { heroines } = mergeHeroines(HEROINES, [remoteHeroine({ no: 0 })]);
    assert.equal(heroines[0].id, 'he-wanxing');
    const d = deriveStory(getHeroine('cheng-mo'));
    assert.equal(d.heroineId, 'cheng-mo');
    assert.equal(introsOf(d)[0].sceneTag, getHeroine('cheng-mo').opening.sceneTag);
    assert.ok(d.roles.length >= 2);
    return d.title;
  }],
];
