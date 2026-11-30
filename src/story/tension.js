/**
 * Consequence and tension: cold periods (story mode).
 *
 * hs.cold = { turnsLeft, reason } while she is cold; hs.negStreak counts negative turns in a row.
 *   start  — a turn delta <= tension.coldTriggerDelta, `coldAfterNegatives` negative turns in a row,
 *            or a choice / tension option with `cold: true`
 *   during — positive gains are scaled by coldGainFactor (rounded down) and the prompt tells her to
 *            be cool and brief; the mock responder answers coldly
 *   end    — an apology (tension.apologyKeywords + heroine.coldRecovery.keywords) ends it early;
 *            otherwise it wears off after `coldTurns` turns. A `warm` choice option also ends it.
 */
export function isCold(hs) {
  return Boolean(hs?.cold && hs.cold.turnsLeft > 0);
}

export function startCold(hs, reason, turns) {
  hs.cold = { turnsLeft: turns, reason };
  hs.negStreak = 0;
}

export function endCold(hs) {
  hs.cold = null;
  hs.negStreak = 0;
}

/** Scale a positive delta while cold. */
export function coldScale(delta, hs, t) {
  return delta > 0 && isCold(hs) ? Math.floor(delta * t.coldGainFactor) : delta;
}

/**
 * Update the cold state after a turn's (already scaled) delta.
 * @returns {{ state: 'none'|'started'|'active'|'ended', recovered?: boolean, turnsLeft?: number, reason?: string }}
 */
export function updateCold(hs, { delta, input, heroine, t }) {
  const text = String(input || '');
  if (isCold(hs)) {
    const keys = [...t.apologyKeywords, ...(heroine?.coldRecovery?.keywords || [])];
    if (keys.some((k) => text.includes(k))) {
      endCold(hs);
      return { state: 'ended', recovered: true };
    }
    hs.cold.turnsLeft -= 1;
    if (hs.cold.turnsLeft <= 0) {
      endCold(hs);
      return { state: 'ended', recovered: false };
    }
    return { state: 'active', turnsLeft: hs.cold.turnsLeft, reason: hs.cold.reason };
  }
  hs.negStreak = delta < 0 ? (hs.negStreak || 0) + 1 : 0;
  if (delta <= t.coldTriggerDelta) {
    startCold(hs, 'hurt', t.coldTurns);
    return { state: 'started', turnsLeft: t.coldTurns, reason: 'hurt' };
  }
  if (hs.negStreak >= t.coldAfterNegatives) {
    startCold(hs, 'disappointed', t.coldTurns);
    return { state: 'started', turnsLeft: t.coldTurns, reason: 'disappointed' };
  }
  return { state: 'none' };
}

/** Which tension scene (jealousy / misunderstanding) does this input trigger, if any? */
export function findTension(heroine, hs, { input, stageIndex, stages, cooldownTurns }) {
  const turn = hs.stats?.totalTurns || 0;
  if (hs.lastTensionTurn !== undefined && turn - hs.lastTensionTurn < cooldownTurns) return null;
  const text = String(input || '');
  for (const ts of heroine.tensions || []) {
    const min = ts.minStage ? stages.findIndex((s) => s.id === ts.minStage) : 0;
    if (stageIndex < min) continue;
    if (ts.once && hs.tensionsSeen?.includes(ts.id)) continue;
    if ((ts.keywords || []).some((k) => text.includes(k))) return ts;
  }
  return null;
}
