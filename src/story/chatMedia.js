/**
 * In-chat photo / video messages (supplement 5) — the DOM-free rules.
 *
 * Message shape (a beat in the chat stream, also kept on the heroine's turn record as `media[]`):
 *   beat  { type: 'photo' | 'video', who: '@heroine', entry }
 *   entry { id|null, url, kind: 'photo'|'video', scene, mood|null, poster|null, title, source: 'library'|'live' }
 *
 * Library selection reuses the supplement-3 rules unchanged: the hint picks the scene tag(s), then
 * pickSceneMedia() applies scene tag + mood preference + unlock availability. No match = no photo.
 */
import { SCENE_HINT_WORDS, SCENES } from '../data/scenes.js';
import { isMediaAvailable, pickSceneMedia } from './media.js';
import { hashStr, seededRandom } from '../core/util.js';

/** Scene keywords that name a place (2+ characters; single characters like 花 / 家 match too much). */
const SCENE_TEXT_WORDS = [...new Set(Object.values(SCENES).flatMap((s) => s.keywords || []).filter((k) => k.length >= 2))];

const STOP = new Set(['a', 'an', 'the', 'at', 'in', 'on', 'of', 'with', 'my', 'her', 'his', 'me', 'you', 'your', 'and', 'to', 'for', 'from', 'is', 'just', 'some', 'by', 'near', 'photo', 'picture', 'pic', 'selfie', 'shot', 'image', 'she', 'i']);
const stem = (w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);

/** Lower-cased content words of an English hint. */
export function hintWords(hint) {
  return [...new Set(String(hint ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2 && !STOP.has(w)).map(stem))];
}

/** How many hint words name this scene (its tag parts + its English keywords). */
export function sceneHintScore(tag, words) {
  const vocab = new Set([...String(tag).toLowerCase().split(/[_-]+/), ...(SCENE_HINT_WORDS[tag] || [])].map(stem));
  return words.filter((w) => vocab.has(w)).length;
}

/** Scene tags the hint points at, best first (ties: the current scene, then `tags` order). */
export function scenesForHint(hint, tags, currentScene = '') {
  const words = hintWords(hint);
  if (!words.length) return [];
  return [...new Set(tags)]
    .map((tag, i) => ({ tag, i, score: sceneHintScore(tag, words) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (b.tag === currentScene) - (a.tag === currentScene) || a.i - b.i)
    .map((x) => x.tag);
}

/**
 * Library photo (or video, `kind`) for a hint: the scene tags the hint names, in rank order, each
 * tried with pickSceneMedia (mood preferred, unlock rules applied). null when nothing matches.
 */
export function pickLibraryMedia(lib, { hint, mood = null, ctx, seed = '', currentScene = '', kind = 'photo' }) {
  const list = (kind === 'video' ? lib?.videos : lib?.photos) || [];
  if (!list.length) return null;
  const tags = list.map((e) => e.scene).filter((t) => typeof t === 'string' && t);
  for (const sceneTag of scenesForHint(hint, tags, currentScene)) {
    const e = pickSceneMedia(lib, { sceneTag, mood, ctx, seed, kind });
    if (e) return e;
  }
  return null;
}

/**
 * Mock mode stand-in for a live photo: a library photo for the hint, else one for the current
 * scene, else any available photo of hers, else her portrait (the existing placeholder).
 */
export function mockLivePhoto(lib, { hint, sceneTag = '', mood = null, ctx, seed = '', placeholder = '' }) {
  const byHint = pickLibraryMedia(lib, { hint, mood, ctx, seed, currentScene: sceneTag });
  if (byHint) return byHint;
  const here = sceneTag ? pickSceneMedia(lib, { sceneTag, mood, ctx, seed }) : null;
  if (here) return here;
  const any = (lib?.photos || []).filter((e) => isMediaAvailable(e, ctx));
  if (any.length) return any[Math.floor(seededRandom(hashStr(`${seed}|any`))() * any.length) % any.length];
  return placeholder ? { id: null, url: placeholder, kind: 'photo', scene: sceneTag || '', title: '' } : null;
}

/** Public view of a chat media entry (what beats, turn records and the UI carry). */
export function chatMediaView(e, source) {
  if (!e?.url) return null;
  return { id: e.id ?? null, url: e.url, kind: e.kind === 'video' ? 'video' : 'photo', scene: e.scene || '', mood: e.mood || null, poster: e.poster || null, title: e.title || '', source };
}

export const mediaBeat = (entry) => ({ type: entry.kind === 'video' ? 'video' : 'photo', who: '@heroine', entry });

/** Did the player ask for a photo? (the mock responder uses this; real models read the text) */
export function wantsPhoto(text) {
  return /照片|相片|自拍|写真|拍(?:一)?张|发(?:一)?张|photo|selfie/i.test(String(text ?? ''));
}

/**
 * Does this bit of conversation reference something worth a photo — a photo itself, a place she
 * could be, or a thing she could show? Words: config `chatMedia.chipContextWords` plus every scene
 * keyword (data/scenes.js).
 */
export function photoWorthy(text, words = []) {
  const t = String(text ?? '');
  if (!t.trim()) return false;
  return [...words, ...SCENE_TEXT_WORDS].some((w) => w && t.includes(w));
}

/**
 * Suggestion chip「让她发张照片」, never right after the player asked for one, and replacing the 3rd
 * chip when there are three. Two ways in:
 *   scheduled  — with 2-3 model suggestions, from turn `chipMinTurns`, every `chipEvery` turns, not
 *                within `chipEvery` turns of her last photo;
 *   contextual — the player's line or her reply references photos / places / objects
 *                (photoWorthy): with 1-3 suggestions, at least `chipContextGap` turns after her last
 *                photo and after the chip was last offered.
 */
export function withPhotoChip(list, { totalTurns, lastPhotoTurn, lastChipTurn, input = '', context = '', cm }) {
  const chip = cm?.enabled === false ? '' : String(cm?.photoChip || '').trim();
  if (!chip || !list.length || list.includes(chip) || wantsPhoto(input)) return list;
  const gap = Math.max(1, cm.chipContextGap ?? 3);
  const since = (t) => (Number.isFinite(t) ? totalTurns - t : Infinity);
  if (cm.chipContext !== false && photoWorthy(`${input} ${context}`, cm.chipContextWords || []) && since(lastPhotoTurn) >= gap && since(lastChipTurn) >= gap) return [...list.slice(0, 2), chip];
  if (list.length < 2) return list;
  const min = Math.max(1, cm.chipMinTurns ?? 3);
  const every = Math.max(1, cm.chipEvery ?? 5);
  if (totalTurns < min || (totalTurns - min) % every !== 0) return list;
  if (Number.isFinite(lastPhotoTurn) && totalTurns - lastPhotoTurn < every) return list;
  return [...list.slice(0, 2), chip];
}

/**
 * The photo she promised in a reply, in the same turn: resolves with the photo beat when the live
 * request settles within `waitMs` (null when it failed), or with null after `waitMs` — then the
 * late photo is handed to `onLate` when it arrives. `onSlow` fires once if the photo was not ready
 * immediately (the UI shows a small "正在拍照…" hint). Never rejects.
 */
export async function awaitPromisedPhoto(pending, { waitMs = 8000, wait, onSlow, onLate } = {}) {
  if (!pending) return null;
  const NOT_YET = Symbol('not-yet');
  const safe = Promise.resolve(pending).catch(() => null);
  let beat = await Promise.race([safe, wait(0).then(() => NOT_YET)]);
  if (beat === NOT_YET) {
    onSlow?.();
    beat = await Promise.race([safe, wait(waitMs).then(() => NOT_YET)]);
  }
  if (beat === NOT_YET) {
    safe.then((late) => late && onLate?.(late));
    return null;
  }
  return beat || null;
}
