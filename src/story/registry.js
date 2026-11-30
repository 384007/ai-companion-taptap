/**
 * Content registry: bundled heroine + story modules merged with the remote registry
 * (GET {base}/v1/heroines). Every screen and the engine read heroines and stories from here, so a
 * heroine added server-side appears with zero package changes.
 *
 * Merge rules
 *   - Remote wins per id (whole object). Remote entries that fail validation are dropped and the
 *     bundled version (if any) stays, so a bad server push cannot break the client.
 *   - A replaced heroine keeps the bundled portrait as `portraitFallback`, so an absolute remote
 *     portrait URL that fails to load falls back to the packaged image (then to the placeholder).
 *   - Remote stories come from `payload.stories[]` and from `heroine.story` embedded in a remote
 *     heroine. A heroine with no story at all gets a story derived from her own data.
 *   - The last valid remote payload is cached in storage and applied at the next boot before the
 *     network answers (offline launches see the same registry).
 */
import { validateHeroine } from './heroineSchema.js';
import { validateStory } from './storySchema.js';

const SAFE_IMAGE = /^(?:https:\/\/|\.?\/?assets\/)/;

function sortHeroines(list) {
  const no = (x) => (Number.isFinite(Number(x.no)) ? Number(x.no) : 999);
  return [...list].sort((a, b) => no(a) - no(b) || String(a.id).localeCompare(String(b.id)));
}

/** A playable story built from a heroine module alone (for heroines that ship without one). */
export function deriveStory(h) {
  const finalHeart = [...(h.heartEvents || [])].sort((a, b) => b.stage - a.stage)[0];
  return {
    id: `story-${h.id}`,
    heroineId: h.id,
    no: h.no,
    derived: true,
    title: h.opening?.title || h.name,
    hook: String(h.tagline || h.summary || '').slice(0, 40),
    cover: '',
    synopsis: [h.summary, h.background].filter(Boolean).join(''),
    tags: (h.personality || []).slice(0, 3).length ? (h.personality || []).slice(0, 3) : ['恋爱'],
    worldNotes: [`故事发生在${h.city || '一座城市'}。`, `${h.name}是一位${h.job || '普通人'}。`],
    roles: [
      { id: 'stranger', name: '偶然相遇的人', desc: `你与${h.name}素不相识，今天是第一次见面。` },
      { id: 'newcomer', name: '新来的邻居', desc: `你刚搬到${h.city || '这座城市'}，住得离她不远。` },
    ],
    defaultNickname: '你',
    intros: [
      {
        id: 'main',
        title: h.opening?.title || '序章',
        summary: '与她的第一次相遇。',
        sceneTag: h.opening?.sceneTag,
        beats: [{ type: 'narration', text: `${h.city ? `${h.city}。` : ''}你以{{role}}的身份，走进了${h.name}的故事。` }],
        starters: ['你好，初次见面', '（安静地看着她）', '这里真是个好地方'],
      },
    ],
    endings: finalHeart
      ? [
          {
            id: 'together',
            title: '故事的答案',
            rarity: 'SSR',
            summary: `你与${h.name}终于走到了彼此身边。`,
            sceneTag: finalHeart.sceneTag,
            conditions: { minStage: 'lover', flags: [`heart:${finalHeart.id}`] },
            beats: [{ type: 'narration', text: `你和${h.name}都知道，这个故事已经有了答案。` }, { type: 'line', who: '@heroine', text: '以后的每一天，也请多指教。' }],
          },
        ]
      : [],
  };
}

export function mergeHeroines(bundled, remote, { stageCount = 5 } = {}) {
  const map = new Map(bundled.map((h) => [h.id, h]));
  const report = { added: [], replaced: [], rejected: [] };
  for (const r of Array.isArray(remote) ? remote : []) {
    const errs = validateHeroine(r, stageCount);
    if (r?.portrait && !SAFE_IMAGE.test(String(r.portrait))) errs.push('portrait must be an https URL or an assets/ path');
    if (errs.length) {
      report.rejected.push({ id: r?.id || '?', errors: errs });
      continue;
    }
    const prev = map.get(r.id);
    const merged = { ...r };
    if (prev && prev.portrait && prev.portrait !== r.portrait) merged.portraitFallback = prev.portrait;
    (prev ? report.replaced : report.added).push(r.id);
    map.set(r.id, merged);
  }
  return { heroines: sortHeroines([...map.values()]), report };
}

export function mergeStories(bundled, remote, heroines, { stages } = {}) {
  const byHeroine = new Map(heroines.map((h) => [h.id, h]));
  const getHeroine = (id) => byHeroine.get(id) || null;
  const map = new Map();
  const report = { added: [], replaced: [], rejected: [], derived: [] };
  for (const s of bundled) if (getHeroine(s.heroineId)) map.set(s.id, s);
  for (const s of Array.isArray(remote) ? remote : []) {
    const errs = validateStory(s, { getHeroine, stages });
    if (errs.length) {
      report.rejected.push({ id: s?.id || '?', errors: errs });
      continue;
    }
    (map.has(s.id) ? report.replaced : report.added).push(s.id);
    map.set(s.id, { ...s });
  }
  const covered = new Set([...map.values()].map((s) => s.heroineId));
  for (const h of heroines) {
    if (covered.has(h.id)) continue;
    const d = deriveStory(h);
    map.set(d.id, d);
    report.derived.push(d.id);
  }
  const order = new Map(heroines.map((h, i) => [h.id, i]));
  const stories = [...map.values()].sort((a, b) => order.get(a.heroineId) - order.get(b.heroineId) || (Number(a.no) || 0) - (Number(b.no) || 0) || a.id.localeCompare(b.id));
  return { stories, report };
}

export function createRegistry({ heroines: bundledHeroines, stories: bundledStories, stageCount = 5, stages = null, storage = null, cacheKey = 'lalxs.registry', now = () => Date.now() }) {
  let heroines = [];
  let stories = [];
  let heroMap = new Map();
  let storyMap = new Map();
  let remote = null; // { version, heroines, stories, fetchedAt }
  let lastReport = null;
  const subs = new Set();

  function rebuild() {
    const h = mergeHeroines(bundledHeroines, remote?.heroines || [], { stageCount });
    const embedded = (remote?.heroines || []).filter((x) => x?.story && h.heroines.some((y) => y.id === x.id)).map((x) => ({ heroineId: x.id, ...x.story }));
    const s = mergeStories(bundledStories, [...(remote?.stories || []), ...embedded], h.heroines, { stages });
    heroines = h.heroines;
    stories = s.stories;
    heroMap = new Map(heroines.map((x) => [x.id, x]));
    storyMap = new Map(stories.map((x) => [x.id, x]));
    lastReport = { version: remote?.version ?? null, heroines: h.report, stories: s.report };
    for (const fn of subs) fn(lastReport);
    return lastReport;
  }

  const registry = {
    heroines: () => heroines,
    stories: () => stories,
    getHeroine: (id) => heroMap.get(id) || null,
    getStory: (id) => storyMap.get(id) || null,
    storiesForHeroine: (heroineId) => stories.filter((s) => s.heroineId === heroineId),
    /** The flagship story: first registered story of that heroine. */
    storyForHeroine: (heroineId) => stories.find((s) => s.heroineId === heroineId) || null,
    get version() {
      return remote?.version ?? 'bundled';
    },
    get remoteFetchedAt() {
      return remote?.fetchedAt ?? 0;
    },
    get lastReport() {
      return lastReport;
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    /** Apply a remote payload { version, heroines[], stories?[] }. Returns the merge report. */
    applyRemote(payload, { persist = true } = {}) {
      if (!payload || typeof payload !== 'object' || !Array.isArray(payload.heroines)) throw new Error('registry payload must be { version, heroines: [] }');
      remote = { version: payload.version ?? null, heroines: payload.heroines, stories: Array.isArray(payload.stories) ? payload.stories : [], fetchedAt: payload.fetchedAt || now() };
      const report = rebuild();
      if (persist && storage) {
        try {
          storage.setItem(cacheKey, JSON.stringify(remote));
        } catch {
          /* quota: the cache is an optimisation only */
        }
      }
      return report;
    },
    /** Apply the cached remote payload, if any. */
    loadCache() {
      if (!storage) return null;
      try {
        const raw = storage.getItem(cacheKey);
        if (!raw) return null;
        return registry.applyRemote(JSON.parse(raw), { persist: false });
      } catch {
        return null;
      }
    },
    /** Fetch from the backend and merge. Network failure keeps the current (bundled/cached) registry. */
    async sync(backend) {
      try {
        const payload = await backend.fetchRegistry();
        return { ok: true, report: registry.applyRemote(payload) };
      } catch (err) {
        return { ok: false, error: err?.message || String(err), offline: Boolean(err?.offline) };
      }
    },
  };
  rebuild();
  return registry;
}
