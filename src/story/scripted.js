/**
 * Written episodes (story mode). story.episodes = [{
 *   id, title, goal, hook, sceneTag?, opening[],               // shown when the episode opens
 *   objective: { minGain?, keywords?[], flags?[] },            // all given parts must be met
 *   bonusFlags?[], rating?: { S, A },                           // S/A/B thresholds on points
 *   maxTurns?, next?, coldNext?,                                // follow-ups (ids) on complete / cold
 *   kind?: 'main' | 'mend',                                     // mend = the cold follow-up
 *   choicePoint?: { atTurn, prompt, options[] },               // non-blocking written choice
 *   completeBeats?[], coldBeats?[],
 * }]
 *
 * Each turn the engine updates hs.episode.gained (net affection this episode) and keywordHit.
 * The goal completes once met and at least story.scriptedEpisodeMinTurns turns were played; it
 * ends cold when maxTurns is reached first (stalling). Complete -> `next`; cold -> `coldNext`
 * (a different written follow-up). A mend episode returns to the main line it interrupted.
 * When the written episodes run out, the infinite generated episodes take over.
 *
 * Rating: points = gained + 3 per bonus flag held (+ the goal's flags). S >= rating.S
 * (default minGain + 6), A >= rating.A (default minGain + 2), otherwise B.
 */
import { hasKeyFlag } from './choices.js';

export const scriptedEpisodes = (story) => (Array.isArray(story?.episodes) ? story.episodes : []);
export const episodeById = (story, id) => scriptedEpisodes(story).find((e) => e.id === id) || null;
export const mainEpisodes = (story) => scriptedEpisodes(story).filter((e) => (e.kind || 'main') === 'main');

/** Fields written onto hs.episode when a written episode opens. */
export function scriptedEpisodeFields(ep, extra = {}) {
  return { scriptId: ep.id, title: ep.title, goal: ep.goal, hook: ep.hook, gained: 0, keywordHit: false, choiceOffered: false, ...extra };
}

export function maxTurnsOf(ep, storyCfg) {
  return Math.max(1, Math.min(ep.maxTurns || storyCfg.episodeLength, storyCfg.episodeLength));
}

export function objectiveMet(ep, hs) {
  const o = ep.objective || {};
  const missing = [];
  if (o.minGain !== undefined && (hs.episode.gained || 0) < o.minGain) missing.push(`gain:${o.minGain}`);
  if (o.keywords?.length && !hs.episode.keywordHit) missing.push('keywords');
  for (const f of o.flags || []) if (!hasKeyFlag(hs, f)) missing.push(`flag:${f}`);
  return { met: missing.length === 0, missing };
}

export function rateEpisode(ep, hs) {
  const o = ep.objective || {};
  const bonus = [...(ep.bonusFlags || []), ...(o.flags || [])].filter((f) => hasKeyFlag(hs, f));
  const points = (hs.episode.gained || 0) + 3 * bonus.length;
  const base = o.minGain || 0;
  const S = ep.rating?.S ?? base + 6;
  const A = ep.rating?.A ?? base + 2;
  return { rating: points >= S ? 'S' : points >= A ? 'A' : 'B', points, bonusFlags: bonus };
}

/** Track the player's input against the episode goal. */
export function noteInput(ep, hs, input) {
  if (ep?.objective?.keywords?.some((k) => String(input || '').includes(k))) hs.episode.keywordHit = true;
}

/**
 * Should the current written episode close? Returns null, or
 * { outcome: 'complete'|'cold', rating?, points?, bonusFlags?, nextId, ep }.
 */
export function evaluateEpisode(story, hs, storyCfg) {
  const ep = episodeById(story, hs.episode.scriptId);
  if (!ep) return null;
  const n = hs.episode.turnCount;
  const max = maxTurnsOf(ep, storyCfg);
  const minTurns = Math.min(storyCfg.scriptedEpisodeMinTurns || 1, max);
  const goal = objectiveMet(ep, hs);
  const isMend = ep.kind === 'mend';
  if (goal.met && n >= minTurns) return { outcome: 'complete', ...rateEpisode(ep, hs), nextId: isMend ? hs.episode.returnTo || null : ep.next || null, ep };
  if (n >= max) return { outcome: 'cold', rating: null, points: hs.episode.gained || 0, bonusFlags: [], nextId: isMend ? hs.episode.returnTo || null : ep.coldNext || ep.next || null, ep, returnTo: isMend ? null : ep.next || null };
  return null;
}

/** Validate written episodes; `validateChoice` is injected to avoid a cycle. */
export function validateEpisodes(list, { scenes, validateChoice, checkBeats }) {
  const errs = [];
  if (!Array.isArray(list)) return ['episodes must be an array'];
  const ids = new Set(list.map((e) => e?.id));
  const seen = new Set();
  for (const e of list) {
    const w = `episode ${e?.id || '?'}`;
    if (!e?.id || !/^[a-z0-9-]+$/.test(e.id)) errs.push(`${w}: id must be kebab-case`);
    if (seen.has(e?.id)) errs.push(`duplicate episode id ${e?.id}`);
    seen.add(e?.id);
    if (!e?.title || !e?.goal || !e?.hook) errs.push(`${w}: needs title, goal and hook`);
    if (!e?.objective || !Object.keys(e.objective).length) errs.push(`${w}: needs an objective`);
    for (const k of ['next', 'coldNext']) if (e?.[k] && !ids.has(e[k])) errs.push(`${w}: ${k} "${e[k]}" is not an episode`);
    if (e?.kind && !['main', 'mend'].includes(e.kind)) errs.push(`${w}: kind must be main or mend`);
    if (e?.sceneTag && !scenes[e.sceneTag]) errs.push(`${w}: unknown scene ${e.sceneTag}`);
    if (e?.opening) checkBeats(e.opening, `${w} opening`, errs);
    if (e?.choicePoint) {
      errs.push(...validateChoice(e.choicePoint, `${w} choicePoint`));
      if (!(Number.isInteger(e.choicePoint.atTurn) && e.choicePoint.atTurn > 0)) errs.push(`${w}: choicePoint.atTurn must be a positive integer`);
    }
  }
  return errs;
}
