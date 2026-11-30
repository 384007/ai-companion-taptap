/** Read-only progress summaries for the shelf, detail page, carousel and profile. No DOM. */
import { stageInfo } from './affection.js';

/** State of a story thread: 'new' (never opened), 'setup' (identity chosen, prologue unseen), 'playing'. */
export function storyProgress(save, story, stages) {
  const t = save?.stories?.[story.id];
  if (!t) return { state: 'new', label: '未开始', affection: 0, stage: stages[0], thread: null };
  const info = stageInfo(t.affection, stages);
  if (!t.openingSeen) return { state: 'setup', label: '序章未读', affection: t.affection, stage: info.stage, thread: t };
  return {
    state: 'playing',
    label: `第${t.episode.index}话 · ${info.stage.name}`,
    affection: t.affection,
    stage: info.stage,
    episode: t.episode,
    turns: t.stats?.totalTurns || 0,
    thread: t,
  };
}

/** Every thread with this heroine: character mode first, then her story threads. */
export function threadsOf(save, heroineId) {
  return [save?.heroines?.[heroineId], ...Object.values(save?.stories || {}).filter((t) => t?.heroineId === heroineId)].filter(Boolean);
}

/** The relationship to display for a heroine: the thread with the highest affection. */
export function relationOf(save, heroineId, stages) {
  const best = threadsOf(save, heroineId).sort((a, b) => b.affection - a.affection)[0];
  if (!best) return null;
  return { affection: best.affection, stage: stageInfo(best.affection, stages).stage, thread: best, mode: best.storyId ? 'story' : 'character' };
}
