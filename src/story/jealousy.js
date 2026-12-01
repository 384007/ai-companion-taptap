/**
 * Jealousy engine (supplement 6) — pure rules on one heroine's ledger entry. No DOM, no I/O.
 *
 *   jealousy      0..100 per heroine, global across her lines (save.social.heroines[id].jealousy)
 *   perception    a rival's milestone reaching her: +min..max, scaled by closeness × milestone weight
 *   soothing      soothing / an exclusive date / a clear commitment: −10 / −18 / −25 (config)
 *   decay         −decayPerDay per game day (local calendar day) since she was last touched
 *   llm           the reply's jealousyDelta, clamped to ±llmDeltaMax; ignored on a turn where an
 *                 engine-side event already changed her jealousy (engine events take priority)
 *   tiers         probe ≥30 · scene ≥60 · confront ≥85. Crossing a tier upward fires it once; the
 *                 value then falls back to that tier's floor and every tier at or below it is
 *                 disarmed. A tier re-arms when jealousy drops below its threshold again.
 */
import { clamp, daysBetween } from '../core/util.js';

export const TIERS = ['probe', 'scene', 'confront'];
export const TIER_NAMES = ['平静', '微酸', '吃醋', '摊牌'];
export const JEALOUSY_MAX = 100;

export const defaultArmed = () => ({ probe: true, scene: true, confront: true });

/** 0 = calm, 1 = probe, 2 = scene, 3 = confront — by the current value. */
export function tierIndex(j, tiers) {
  let idx = 0;
  TIERS.forEach((t, i) => {
    if (j >= tiers[t]) idx = i + 1;
  });
  return idx;
}

/** Jealousy gained when a rival's milestone reaches her. */
export function perceptionDelta({ closeness = 0.5, weight = 0.5 }, cfg) {
  const { min, max } = cfg.perception;
  const k = clamp(Number(closeness) || 0, 0, 1) * clamp(Number(weight) || 0, 0, 1);
  return clamp(Math.round(min + (max - min) * k), min, max);
}

/** Strongest soothing kind in the player's input ('commitment' > 'exclusive' > 'soothe'), or null. */
export function detectSoothe(input, cfg) {
  const text = String(input || '');
  for (const kind of ['commitment', 'exclusive', 'soothe']) if ((cfg.sootheKeywords?.[kind] || []).some((k) => text.includes(k))) return kind;
  return null;
}

/** Jealousy change of a soothing kind (negative). */
export const sootheDelta = (kind, cfg) => -Math.abs(cfg.soothe?.[kind] || 0);

/** The model's jealousyDelta: an integer clamped to ±max; anything malformed is 0. */
export function clampLlmDelta(v, max = 10) {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').match(/^[+-]?\d+$/)?.[0]);
  return Number.isFinite(n) ? clamp(Math.round(n), -max, max) : 0;
}

/**
 * Apply a change and fire at most one tier (the highest newly crossed).
 * @returns {{ before, after, delta, fired: 'probe'|'scene'|'confront'|null }}
 */
export function applyJealousy(entry, delta, tiers) {
  if (!entry.armed) entry.armed = defaultArmed();
  const before = clamp(Number(entry.jealousy) || 0, 0, JEALOUSY_MAX);
  let after = clamp(Math.round(before + (Number(delta) || 0)), 0, JEALOUSY_MAX);
  for (const t of TIERS) if (after < tiers[t]) entry.armed[t] = true;
  let fired = null;
  for (let i = TIERS.length - 1; i >= 0; i--) {
    const t = TIERS[i];
    if (after >= tiers[t] && entry.armed[t]) {
      fired = t;
      after = tiers[t]; // falls back to the tier floor
      for (let k = 0; k <= i; k++) entry.armed[TIERS[k]] = false;
      break;
    }
  }
  entry.jealousy = after;
  return { before, after, delta: after - before, fired };
}

/** Natural decay for the game days since `entry.lastDay`. Never fires a tier. */
export function decayJealousy(entry, today, cfg) {
  const days = entry.lastDay ? Math.max(0, daysBetween(entry.lastDay, today)) : 0;
  entry.lastDay = today;
  if (!days || !entry.jealousy) return 0;
  return applyJealousy(entry, -days * cfg.decayPerDay, cfg.tiers).delta;
}
