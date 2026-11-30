/**
 * Endings. A story may define `endings[]`:
 *   { id, title, rarity: 'N'|'R'|'SR'|'SSR', summary, sceneTag?, beats[],
 *     conditions: { minStage?, maxStage?, flags?[], anyFlags?[], minEpisode?, minTurns? } }
 *
 * Stages are referenced by id (config.affection.stages[].id). Flag conditions match the thread's
 * long-term flags (story bible) by exact key or substring; the special form `heart:<eventId>`
 * matches a heart event the player has already unlocked. The engine checks conditions
 * periodically (every `story.endingCheckEvery` turns, on a stage change and when an episode
 * closes). Reaching an ending does not stop the story; it is recorded and shown in the gallery.
 */
import { stageIndexFor } from './affection.js';

export const RARITIES = ['N', 'R', 'SR', 'SSR'];
export const RARITY_LABEL = { N: '普通结局', R: '稀有结局', SR: '珍贵结局', SSR: '命定结局' };

export function stageIndexById(stages, id) {
  return stages.findIndex((s) => s.id === id);
}

/** Does the thread satisfy flag `f`? */
export function hasFlag(hs, heroineId, f) {
  const key = String(f);
  if (key.startsWith('heart:')) {
    // a heart event counts once it has been seen; in story mode its choice must also be made
    const ev = key.slice(6);
    const pending = (hs.pending || []).some((p) => p.source === 'heart' && p.id === ev);
    return (hs.unlocked || []).includes(`${heroineId}:${ev}`) && !pending;
  }
  const flags = Object.keys(hs.bible?.flags || {});
  if (flags.some((k) => k === key || k.includes(key))) return true;
  return (hs.bible?.facts || []).some((x) => String(x).includes(key));
}

/** @returns {{ met: boolean, missing: string[] }} */
export function endingMet(ending, hs, { stages, heroineId }) {
  const c = ending.conditions || {};
  const missing = [];
  const stage = stageIndexFor(hs.affection, stages);
  if (c.minStage && stage < stageIndexById(stages, c.minStage)) missing.push(`minStage:${c.minStage}`);
  if (c.maxStage && stage > stageIndexById(stages, c.maxStage)) missing.push(`maxStage:${c.maxStage}`);
  for (const f of c.flags || []) if (!hasFlag(hs, heroineId, f)) missing.push(`flag:${f}`);
  if (c.anyFlags?.length && !c.anyFlags.some((f) => hasFlag(hs, heroineId, f))) missing.push(`anyFlag:${c.anyFlags.join('|')}`);
  if (c.minEpisode && hs.episode.index < c.minEpisode) missing.push(`minEpisode:${c.minEpisode}`);
  if (c.minTurns && (hs.stats?.totalTurns || 0) < c.minTurns) missing.push(`minTurns:${c.minTurns}`);
  return { met: missing.length === 0, missing };
}

/** Endings newly met by this thread (not yet recorded in hs.endings). Highest rarity first. */
export function newlyMetEndings(story, hs, opts) {
  const got = new Set((hs.endings || []).map((e) => e.id));
  return (story.endings || [])
    .filter((e) => !got.has(e.id) && endingMet(e, hs, opts).met)
    .sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity));
}

/** Human-readable unlock hint for a locked ending card. */
export function endingRequirement(ending, { stages, heroine }) {
  const c = ending.conditions || {};
  const parts = [];
  if (c.minStage) parts.push(`好感达到「${stages[stageIndexById(stages, c.minStage)]?.name || c.minStage}」`);
  if (c.maxStage) parts.push(`好感不超过「${stages[stageIndexById(stages, c.maxStage)]?.name || c.maxStage}」`);
  for (const f of c.flags || []) {
    if (String(f).startsWith('heart:')) parts.push(`经历心动事件「${heroine?.heartEvents?.find((e) => e.id === f.slice(6))?.title || '？'}」`);
    else parts.push('某段特别的回忆');
  }
  if (c.anyFlags?.length) parts.push('某段特别的回忆');
  if (c.minEpisode) parts.push(`故事进行到第${c.minEpisode}话`);
  if (c.minTurns) parts.push(`累计对话 ${c.minTurns} 次`);
  return [...new Set(parts)].join(' · ') || '继续你们的故事';
}

/** Has `endingId` been reached in any thread of this story? */
export function endingReached(save, storyId, endingId) {
  return Boolean(save?.stories?.[storyId]?.endings?.some((e) => e.id === endingId));
}
