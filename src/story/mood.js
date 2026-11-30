/**
 * Mood & surprise.
 *
 * heroine.moods = [{ id, name, weight?, prompt, greeting?, tone? }]
 *   One mood is rolled per app session per heroine (seeded by session id + heroine id, so it is
 *   stable for the session and reproducible in tests). It adds a 【今日状态】 line to the prompt,
 *   tints the daily greeting and gates surprise events that list `moods`.
 *
 * heroine.surprises = [{ id, title, minStage?, moods?[], beats[], choice? }]
 *   After an otherwise quiet story turn, a seeded roll (surprise.chance) may play one unseen,
 *   eligible surprise, at most once every surprise.cooldownTurns turns.
 */
import { hashStr, seededRandom } from '../core/util.js';

export function rollMood(heroine, sessionId) {
  const moods = heroine?.moods || [];
  if (!moods.length) return null;
  const total = moods.reduce((n, m) => n + (m.weight ?? 1), 0);
  let r = seededRandom(hashStr(`${sessionId}|${heroine.id}|mood`))() * total;
  for (const m of moods) {
    r -= m.weight ?? 1;
    if (r < 0) return m;
  }
  return moods[moods.length - 1];
}

/** Ensure this thread has a mood for the current session. Returns the mood (or null). */
export function sessionMood(hs, heroine, sessionId) {
  if (!heroine?.moods?.length) return null;
  if (!hs.session || hs.session.id !== sessionId || !heroine.moods.some((m) => m.id === hs.session.moodId)) {
    hs.session = { id: sessionId, moodId: rollMood(heroine, sessionId).id };
  }
  return heroine.moods.find((m) => m.id === hs.session.moodId) || null;
}

export function pickSurprise(heroine, hs, { stageIndex, stages, mood, chance, cooldownTurns, seed }) {
  const pool = heroine?.surprises || [];
  if (!pool.length) return null;
  const turn = hs.stats?.totalTurns || 0;
  if (hs.lastSurpriseTurn !== undefined && turn - hs.lastSurpriseTurn < cooldownTurns) return null;
  if (seededRandom(hashStr(`${seed}|${turn}|surprise`))() >= chance) return null;
  const seen = new Set(hs.surprisesSeen || []);
  const eligible = pool.filter((s) => {
    const min = s.minStage ? stages.findIndex((x) => x.id === s.minStage) : 0;
    return !seen.has(s.id) && stageIndex >= min && (!s.moods?.length || (mood && s.moods.includes(mood.id)));
  });
  if (!eligible.length) return null;
  return eligible[Math.floor(seededRandom(hashStr(`${seed}|${turn}|pick`))() * eligible.length) % eligible.length];
}
