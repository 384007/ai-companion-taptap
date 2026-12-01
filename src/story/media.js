/**
 * Per-heroine media library (photos + videos). Every entry is data:
 *   { id, url, kind: 'photo'|'video', scene, mood?, unlock, ref?, title?, poster?, use? }
 *
 *   unlock  'free'                 always available
 *           'stage:N'              best relationship stage with her (any thread) >= N
 *           'heart-event[:id]'     that heart event has been reached (id from `ref` or after the colon)
 *           'ending[:id]'          that ending has been reached in any of her stories
 *           'gallery'              discovered in play: it can appear in scenes, and is collected
 *                                  into the gallery the first time it is shown
 *   use     optional hints, e.g. 'greeting' for the daily-greeting video
 *
 * Sources, merged per heroine (later wins per id):
 *   1. `photos[]` / `videos[]` on the heroine data (remote registry; bundled modules ship none)
 *   2. the per-heroine media endpoint, fetched lazily the first time she is needed
 *      (live: GET {base}/v1/heroines/{id}/media; mock: a small sample library)
 * Entry counts are never assumed; a library of 100+ entries is the normal production case.
 * Images themselves are loaded lazily by the UI (only when shown or scrolled into view).
 */
import { hashStr, seededRandom } from '../core/util.js';
import { relationOf } from './progress.js';
import { stageIndexFor } from './affection.js';

export const MEDIA_KINDS = ['photo', 'video'];
export const UNLOCK_KINDS = ['free', 'stage', 'heart-event', 'ending', 'gallery'];
const SAFE_URL = /^(?:https:\/\/|\.?\/?assets\/)/;
const EMPTY = Object.freeze({ photos: [], videos: [], byId: new Map(), size: 0 });

export function parseUnlock(entry) {
  const raw = String(entry?.unlock ?? 'free');
  const i = raw.indexOf(':');
  const kind = i < 0 ? raw : raw.slice(0, i);
  const arg = i < 0 ? entry?.ref : raw.slice(i + 1);
  if (kind === 'stage') return { kind, arg: Number(arg) };
  return { kind, arg: arg === undefined || arg === '' ? null : String(arg) };
}

export function validateMediaEntry(e) {
  const errs = [];
  const w = `media ${e?.id || '?'}`;
  if (!e?.id || !/^[a-z0-9][a-z0-9_-]*$/i.test(e.id)) errs.push(`${w}: id must be [a-z0-9_-]`);
  if (!MEDIA_KINDS.includes(e?.kind)) errs.push(`${w}: kind must be photo or video`);
  if (!e?.url || !SAFE_URL.test(String(e.url))) errs.push(`${w}: url must be https:// or an assets/ path`);
  if (e?.poster !== undefined && !SAFE_URL.test(String(e.poster))) errs.push(`${w}: poster must be https:// or an assets/ path`);
  if (!e?.scene || typeof e.scene !== 'string') errs.push(`${w}: needs a scene tag`);
  const u = parseUnlock(e);
  if (!UNLOCK_KINDS.includes(u.kind)) errs.push(`${w}: unlock must be one of ${UNLOCK_KINDS.join('|')}`);
  if (u.kind === 'stage' && !(Number.isInteger(u.arg) && u.arg >= 0)) errs.push(`${w}: stage:N needs an integer N`);
  if ((u.kind === 'heart-event' || u.kind === 'ending') && !u.arg) errs.push(`${w}: ${u.kind} needs a ref`);
  return errs;
}

/**
 * Merge sources into one library. Invalid entries are dropped (reported in `rejected`), ids are
 * unique (later source wins). Photos and videos keep their source order.
 */
export function normalizeLibrary(...sources) {
  const byId = new Map();
  const rejected = [];
  for (const src of sources) {
    if (!src) continue;
    for (const list of [src.photos, src.videos]) {
      for (const e of Array.isArray(list) ? list : []) {
        const errs = validateMediaEntry(e);
        if (errs.length) rejected.push({ id: e?.id || '?', errors: errs });
        else byId.set(e.id, { ...e });
      }
    }
  }
  const all = [...byId.values()];
  return { photos: all.filter((e) => e.kind === 'photo'), videos: all.filter((e) => e.kind === 'video'), byId, size: all.length, rejected };
}

/** What the player has reached with this heroine, across every thread. */
export function unlockContext(save, heroineId, stages) {
  const rel = relationOf(save, heroineId, stages);
  const stories = Object.values(save?.stories || {}).filter((t) => t?.heroineId === heroineId);
  const threads = [save?.heroines?.[heroineId], ...stories].filter(Boolean);
  const hearts = new Set();
  for (const t of threads) {
    for (const u of t.unlocked || []) if (u.startsWith(`${heroineId}:`)) hearts.add(u.slice(heroineId.length + 1));
    for (const p of t.pending || []) if (p.source === 'heart') hearts.delete(p.id); // still waiting for the choice
  }
  const peak = Math.max(-1, ...threads.map((t) => (Number.isInteger(t.peakStage) ? t.peakStage : stageIndexFor(t.affection || 0, stages))));
  return {
    stage: Math.max(rel ? stageIndexFor(rel.affection, stages) : 0, peak),
    hearts,
    endings: new Set(stories.flatMap((t) => (t.endings || []).map((e) => e.id))),
    seen: new Set(save?.media?.[heroineId]?.seen || []),
  };
}

/** Collected (shown as unlocked in the gallery)? */
export function isMediaUnlocked(entry, ctx) {
  const u = parseUnlock(entry);
  switch (u.kind) {
    case 'free':
      return true;
    case 'stage':
      return ctx.stage >= u.arg;
    case 'heart-event':
      return ctx.hearts.has(u.arg);
    case 'ending':
      return ctx.endings.has(u.arg);
    case 'gallery':
      return ctx.seen.has(entry.id);
    default:
      return false;
  }
}

/** May it appear in a scene right now? Unlocked entries, plus undiscovered 'gallery' ones. */
export function isMediaAvailable(entry, ctx) {
  return parseUnlock(entry).kind === 'gallery' || isMediaUnlocked(entry, ctx);
}

/**
 * Pick the entry for a scene: same scene tag required; a mood match is preferred; ties broken by
 * a seeded roll (deterministic). Returns null when nothing matches -> the UI keeps the portrait.
 */
export function pickSceneMedia(lib, { sceneTag, mood, ctx, seed = '', kind = 'photo', use = null }) {
  const list = (kind === 'video' ? lib?.videos : lib?.photos) || [];
  const tagged = list.filter((e) => e.scene === sceneTag && isMediaAvailable(e, ctx) && (!use || e.use === use));
  if (!tagged.length) return null;
  const moody = mood ? tagged.filter((e) => e.mood === mood) : [];
  const pool = moody.length ? moody : tagged;
  return pool[Math.floor(seededRandom(hashStr(`${seed}|${sceneTag}|${mood}`))() * pool.length) % pool.length];
}

/** Daily-greeting video: one marked use 'greeting' (scene match preferred), else none. */
export function pickGreetingVideo(lib, { sceneTag, ctx, seed = '' }) {
  const vids = (lib?.videos || []).filter((e) => e.use === 'greeting' && isMediaAvailable(e, ctx));
  if (!vids.length) return null;
  const here = vids.filter((e) => e.scene === sceneTag);
  const pool = here.length ? here : vids;
  return pool[Math.floor(seededRandom(hashStr(`${seed}|greeting`))() * pool.length) % pool.length];
}

export function mediaCompletion(lib, ctx) {
  const all = [...(lib?.photos || []), ...(lib?.videos || [])];
  const got = all.filter((e) => isMediaUnlocked(e, ctx)).length;
  const photos = (lib?.photos || []).filter((e) => isMediaUnlocked(e, ctx)).length;
  return { got, total: all.length, pct: all.length ? Math.round((got / all.length) * 100) : 0, photos: { got: photos, total: lib?.photos?.length || 0 }, videos: { got: got - photos, total: lib?.videos?.length || 0 } };
}

/** Record that an entry was shown in play (collects 'gallery' entries). Returns true when new. */
export function markSeen(save, heroineId, id) {
  if (!save.media || typeof save.media !== 'object') save.media = {};
  const m = (save.media[heroineId] ||= { seen: [] });
  if (m.seen.includes(id)) return false;
  m.seen.push(id);
  return true;
}

/** Human-readable unlock hint for a locked tile. */
export function mediaRequirement(entry, { stages, heroine, endingTitle = () => '' }) {
  const u = parseUnlock(entry);
  if (u.kind === 'stage') return `好感达到「${stages[u.arg]?.name || u.arg}」`;
  if (u.kind === 'heart-event') return `心动事件「${heroine?.heartEvents?.find((e) => e.id === u.arg)?.title || '？'}」`;
  if (u.kind === 'ending') return `达成结局「${endingTitle(u.arg) || '？'}」`;
  if (u.kind === 'gallery') return '在故事中偶遇';
  return '';
}

/**
 * Lazy per-heroine library. `get` is synchronous (registry entries + whatever was fetched so far);
 * `load` fetches the heroine's media endpoint once and caches it. A failed fetch keeps what exists.
 */
export function createMediaLibrary({ backend = null, getHeroine }) {
  const fetched = new Map(); // heroineId -> raw { photos, videos } | null
  const inflight = new Map();
  const memo = new Map(); // heroineId -> { heroine, raw, lib }
  return {
    get(heroineId) {
      const h = getHeroine(heroineId);
      if (!h) return EMPTY;
      const raw = fetched.get(heroineId) || null;
      const m = memo.get(heroineId);
      if (m && m.heroine === h && m.raw === raw) return m.lib;
      const lib = normalizeLibrary({ photos: h.photos, videos: h.videos }, raw);
      memo.set(heroineId, { heroine: h, raw, lib });
      return lib;
    },
    loaded: (heroineId) => fetched.has(heroineId),
    async load(heroineId) {
      if (fetched.has(heroineId) || !backend?.fetchMedia) return this.get(heroineId);
      if (!inflight.has(heroineId)) {
        inflight.set(
          heroineId,
          backend
            .fetchMedia(heroineId)
            .then((raw) => fetched.set(heroineId, raw && typeof raw === 'object' ? raw : null))
            .catch(() => {
              /* offline: retry next time */
            })
            .finally(() => inflight.delete(heroineId)),
        );
      }
      await inflight.get(heroineId);
      return this.get(heroineId);
    },
  };
}
