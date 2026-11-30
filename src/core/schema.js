/**
 * Save schema + migration chain.
 *
 * v1 — prototype build: { version:1, affection:{[id]:n}, textSpeed, history:{[id]:[{role,text}]} }
 * v2 — closed beta:     { version:2, settings, wallet:{free,bonus,lastGrantDay}, heroines:{[id]:{affection,turns,episodeIndex}} }
 * v3 — V1.0 (current):  tiered memory (episodes + bible), gallery unlocks, daily state, ad counters.
 *
 * To evolve the schema: bump SAVE_VERSION, add `MIGRATIONS[SAVE_VERSION-1]`, add a test.
 */

export const SAVE_VERSION = 3;

export function createDefaultSave(now = Date.now()) {
  return {
    version: SAVE_VERSION,
    createdAt: now,
    settings: { textSpeed: 'normal', particles: true, ambientMotion: true },
    wallet: { free: 0, bonus: 0, lastGrantDay: '', adsDay: '', adsToday: 0, firstEverGranted: false },
    lastHeroineId: '',
    heroines: {},
  };
}

export function createHeroineSave(heroine, now = Date.now()) {
  return {
    heroineId: heroine.id,
    affection: 0,
    stageIndex: 0,
    turns: [], // [{role:'player'|'heroine', text, narration?, dialogue?, sceneTag?, ts}]
    episode: {
      index: 1,
      title: heroine.firstEpisode?.title || '序章',
      goal: heroine.firstEpisode?.goal || '',
      hook: heroine.firstEpisode?.hook || '',
      turnCount: 0,
      startedAt: now,
    },
    episodes: [], // closed episodes: [{index,title,summary,closedAt}]
    bible: { relationships: [], facts: [], promises: [], openHooks: [], flags: {}, chronicle: '' },
    unlocked: [], // gallery item ids
    openingSeen: false,
    lastSceneTag: heroine.opening?.sceneTag || '',
    lastMoodTag: 'neutral',
    daily: { day: '', gained: 0, firstChatDone: false, greeted: false },
    stats: { totalTurns: 0, createdAt: now },
  };
}

function v1HeroineToV2(affection, history) {
  return { affection: Number(affection) || 0, turns: (history || []).slice(-40), episodeIndex: 1 };
}

export const MIGRATIONS = {
  // v1 -> v2: move flat affection/history into per-heroine records, introduce settings + wallet.
  1(d) {
    const ids = new Set([...Object.keys(d.affection || {}), ...Object.keys(d.history || {})]);
    const heroines = {};
    for (const id of ids) heroines[id] = v1HeroineToV2(d.affection?.[id], d.history?.[id]);
    return {
      settings: { textSpeed: d.textSpeed || 'normal' },
      wallet: { free: 0, bonus: 0, lastGrantDay: '' },
      heroines,
    };
  },
  // v2 -> v3: tiered memory, gallery, daily state, ad counters.
  2(d) {
    const heroines = {};
    for (const [id, h] of Object.entries(d.heroines || {})) {
      const turns = (h.turns || []).map((t) => ({
        role: t.role === 'user' || t.role === 'player' ? 'player' : 'heroine',
        text: String(t.text ?? ''),
        ts: t.ts || 0,
      }));
      heroines[id] = {
        heroineId: id,
        affection: Math.max(0, Math.min(100, Number(h.affection) || 0)),
        stageIndex: -1, // recomputed by the affection engine on first load
        turns,
        episode: { index: Number(h.episodeIndex) || 1, title: '', goal: '', hook: '', turnCount: 0, startedAt: 0 },
        episodes: [],
        bible: { relationships: [], facts: [], promises: [], openHooks: [], flags: {}, chronicle: '' },
        unlocked: [],
        openingSeen: turns.length > 0,
        lastSceneTag: '',
        lastMoodTag: 'neutral',
        daily: { day: '', gained: 0, firstChatDone: false, greeted: false },
        stats: { totalTurns: turns.filter((t) => t.role === 'player').length, createdAt: 0 },
      };
    }
    return {
      createdAt: d.createdAt || 0,
      settings: { textSpeed: 'normal', particles: true, ambientMotion: true, ...(d.settings || {}) },
      wallet: { adsDay: '', adsToday: 0, firstEverGranted: true, free: 0, bonus: 0, lastGrantDay: '', ...(d.wallet || {}) },
      lastHeroineId: '',
      heroines,
    };
  },
};
