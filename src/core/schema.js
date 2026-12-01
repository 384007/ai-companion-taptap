/**
 * Save schema + migration chain.
 *
 * v1 — prototype build: { version:1, affection:{[id]:n}, textSpeed, history:{[id]:[{role,text}]} }
 * v2 — closed beta:     { version:2, settings, wallet:{free,bonus,lastGrantDay}, heroines:{[id]:{affection,turns,episodeIndex}} }
 * v3 — V1.0:           tiered memory (episodes + bible), gallery unlocks, daily state, ad counters.
 * v4 — V2.0 (current):  online. `updatedAt` (last meaningful mutation, drives cloud conflict resolution),
 *                       `stories:{[storyId]: story thread}` (story-mode saves with player identity),
 *                       `lastStoryId`. `heroines` keeps the character-mode (free chat) threads from V1.
 * v5 — supplement 6:    `social` — the cross-line social ledger (per-heroine snapshot, latest milestone,
 *                       jealousy, encounter cooldowns). Seeded from existing threads on migration.
 *
 * To evolve the schema: bump SAVE_VERSION, add `MIGRATIONS[SAVE_VERSION-1]`, add a test.
 */

export const SAVE_VERSION = 5;

/** Affection stage thresholds used by the v4 -> v5 seed (mirrors config.affection.stages[].min). */
const STAGE_MINS = [0, 20, 40, 60, 80];

export function createDefaultSave(now = Date.now()) {
  return {
    version: SAVE_VERSION,
    createdAt: now,
    updatedAt: 0, // 0 = never mutated on this device, so any cloud save wins on first launch
    settings: { textSpeed: 'normal', particles: true, ambientMotion: true, voiceAutoplay: false },
    wallet: { free: 0, bonus: 0, lastGrantDay: '', adsDay: '', adsToday: 0, firstEverGranted: false },
    lastHeroineId: '',
    lastStoryId: '',
    heroines: {},
    stories: {},
    social: createSocialState(),
  };
}

/** Cross-line social ledger (story/social.js documents every field). */
export function createSocialState() {
  return { version: 1, heroines: {}, encounters: {} };
}

export function createLedgerEntry() {
  return {
    stage: 0,
    affection: 0,
    updatedAt: 0,
    milestone: null, // { name, kind, weight, at }
    jealousy: 0,
    armed: { probe: true, scene: true, confront: true },
    lastDay: '',
    lastTrigger: null,
    seen: {},
    known: {},
    probe: null,
    deferred: null,
    carry: null,
  };
}

/**
 * v4 -> v5 seed: each heroine's snapshot is her best affection across story and character threads.
 * No milestones are invented, so nothing fires retroactively.
 */
export function seedSocialState(d) {
  const state = createSocialState();
  for (const t of [...Object.values(d.heroines || {}), ...Object.values(d.stories || {})]) {
    const id = t?.heroineId;
    if (!id || typeof id !== 'string') continue;
    const e = (state.heroines[id] ||= createLedgerEntry());
    const aff = Math.max(0, Math.min(100, Number(t.affection) || 0));
    if (aff >= e.affection) {
      e.affection = aff;
      e.stage = STAGE_MINS.reduce((idx, min, i) => (aff >= min ? i : idx), 0);
      e.updatedAt = Number(t.stats?.createdAt) || 0;
    }
  }
  return state;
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

/**
 * A story-mode thread: the same shape as a heroine save (so the engine treats both alike) plus the
 * story id, the chosen starting scenario, the player's identity and note for that story, the
 * in-world clock and the endings reached. `openingSeen` means "prologue played".
 * Fields added after V2.0 (introId, playerNote, world, endings) are optional: the engine fills
 * defaults for threads saved by V2.0, so no schema bump is needed.
 * @param {object} intro  the chosen intro (story/intros.js), or null for the story's first intro
 */
export function createStorySave(story, heroine, now = Date.now(), intro = null) {
  const base = createHeroineSave(heroine, now);
  const first = intro?.firstEpisode || story.firstEpisode;
  if (first) Object.assign(base.episode, first);
  return {
    ...base,
    storyId: story.id,
    introId: intro?.id || '',
    identity: null, // { nickname, roleId, customRole, skipped } once the setup screen ran
    playerNote: '', // 设定卡: free-text facts about the player, injected every turn
    lastSuggestions: [],
    world: null, // in-world clock, set when the prologue plays (story/status.js)
    endings: [], // [{ id, at, episode }]
    lastSceneTag: intro?.sceneTag || story.prologue?.sceneTag || base.lastSceneTag,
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
  // v3 -> v4: online saves + story mode. V1 heroine threads stay as character-mode threads.
  3(d) {
    return {
      ...d,
      updatedAt: Number(d.updatedAt) || Number(d.savedAt) || Number(d.createdAt) || 0,
      lastStoryId: '',
      stories: {},
    };
  },
  // v4 -> v5: the cross-line social ledger (supplement 6).
  4(d) {
    return { ...d, social: seedSocialState(d) };
  },
};
