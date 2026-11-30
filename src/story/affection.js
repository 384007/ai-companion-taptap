/**
 * Affection engine. The engine, not the LLM, owns the number:
 * the LLM's affectionDelta is clamped and weighted, then blended with deterministic hint scoring
 * (persona likes/dislikes), anti-spam rules and a daily gain cap.
 */
import { clamp } from '../core/util.js';

export function stageIndexFor(value, stages) {
  let idx = 0;
  for (let i = 0; i < stages.length; i++) if (value >= stages[i].min) idx = i;
  return idx;
}

export function stageInfo(value, stages, max = 100) {
  const i = stageIndexFor(value, stages);
  const cur = stages[i];
  const next = stages[i + 1];
  const span = (next ? next.min : max) - cur.min;
  return {
    index: i,
    stage: cur,
    next: next || null,
    progress: span > 0 ? clamp((value - cur.min) / span, 0, 1) : 1,
  };
}

/** Score free text against persona hints. Returns { score, likes:[], dislikes:[] }. */
export function hintScore(input, heroine, cfg) {
  const text = String(input || '');
  const likes = (heroine.affectionHints?.likes || []).filter((k) => text.includes(k));
  const dislikes = (heroine.affectionHints?.dislikes || []).filter((k) => text.includes(k));
  const score = (likes.length ? cfg.likeBonus : 0) + (dislikes.length ? cfg.dislikePenalty : 0);
  return { score, likes, dislikes };
}

/**
 * @param {object} p
 * @param {number} p.llmDelta  raw delta suggested by the model
 * @param {string} p.input     player input
 * @param {object} p.heroine
 * @param {object} p.hs        heroine save (reads turns + daily)
 * @param {object} p.cfg       config.affection
 */
export function computeDelta({ llmDelta, input, heroine, hs, cfg }) {
  const reasons = [];
  const text = String(input || '').trim();
  const llm = clamp(Math.round(Number(llmDelta) || 0), cfg.llmDeltaMin, cfg.llmDeltaMax);
  const hint = hintScore(text, heroine, cfg);
  let delta = Math.round(llm * cfg.llmWeight) + hint.score;
  if (hint.likes.length) reasons.push(`like:${hint.likes[0]}`);
  if (hint.dislikes.length) reasons.push(`dislike:${hint.dislikes[0]}`);

  // anti-spam: too short, or repeating one of the last 3 player lines
  const recentPlayer = hs.turns.filter((t) => t.role === 'player').slice(-3).map((t) => t.text.trim());
  if (text.replace(/[\s（）()。.!！?？~～]/g, '').length < cfg.minMeaningfulInputChars) {
    delta = Math.min(delta, 0);
    reasons.push('too_short');
  } else if (recentPlayer.includes(text)) {
    delta = Math.min(delta, 0);
    reasons.push('repeat');
  }

  if (!hs.daily.firstChatDone) {
    delta += cfg.dailyFirstChatBonus;
    reasons.push('daily_first_chat');
  }

  delta = clamp(delta, cfg.perTurnMin, cfg.perTurnMax);
  if (delta > 0) {
    const room = Math.max(0, cfg.dailyGainCap - hs.daily.gained);
    if (delta > room) reasons.push('daily_cap');
    delta = Math.min(delta, room);
  }
  return { delta, llm, reasons };
}

/**
 * Apply a delta to hs.affection. Returns the stage indices crossed upward (for heart events).
 */
export function applyAffection(hs, delta, cfg) {
  const before = hs.affection;
  const after = clamp(before + delta, 0, cfg.max);
  hs.affection = after;
  if (delta > 0) hs.daily.gained += after - before;
  const crossed = [];
  for (let i = 1; i < cfg.stages.length; i++) {
    const m = cfg.stages[i].min;
    if (before < m && after >= m) crossed.push(i);
  }
  hs.stageIndex = stageIndexFor(after, cfg.stages);
  return { before, after, delta: after - before, crossed };
}
