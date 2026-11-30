/**
 * Choice points and persistent "key flags".
 *
 * A choice definition: { prompt, options: [{ id, label, beats[], flag?, memory?, affection?, cold?, warm? }] }
 *   label     what the player says / does (shown on the button)
 *   beats     her reaction (scripted)
 *   flag      persistent key flag she remembers (rendered into every prompt, never trimmed)
 *   memory    a fact added to the story bible
 *   affection engine-applied delta (-6..6)
 *   cold      starts a cold period; warm ends one
 *
 * Pending choices live in hs.pending (a queue). A `blocking` choice (heart events, tension scenes)
 * replaces free chat until answered; a non-blocking one (episode choice points, surprises) is
 * offered alongside free input and is dropped if the player types instead.
 *
 * Scripted beats may carry `ifFlag` / `unlessFlag` so later scenes call back to earlier choices.
 */
export const MAX_CHOICE_AFFECTION = 6;

export function hasKeyFlag(hs, flag) {
  return Boolean(hs?.keyFlags?.includes(flag) || hs?.bible?.flags?.[flag]);
}

export function setKeyFlag(hs, flag) {
  if (!flag) return;
  if (!Array.isArray(hs.keyFlags)) hs.keyFlags = [];
  if (!hs.keyFlags.includes(flag)) hs.keyFlags.push(flag);
  hs.bible.flags[flag] = true;
}

/** Keep beats whose ifFlag / unlessFlag conditions hold for this thread. */
export function filterBeats(beats, hs) {
  return (beats || []).filter((b) => (!b.ifFlag || hasKeyFlag(hs, b.ifFlag)) && (!b.unlessFlag || !hasKeyFlag(hs, b.unlessFlag))).map(({ ifFlag, unlessFlag, ...rest }) => rest);
}

/** Snapshot a choice definition into a pending entry (the full options are kept for resolution). */
export function makePending({ source, id, def, blocking, ref = {} }) {
  return { source, id, prompt: def.prompt || '', blocking: Boolean(blocking), options: structuredClone(def.options || []), ref };
}

/** What the UI sees: no reaction beats or effects, only labels. */
export function publicChoice(p) {
  return p ? { source: p.source, id: p.id, prompt: p.prompt, blocking: p.blocking, options: p.options.map((o) => ({ id: o.id, label: o.label })) } : null;
}

export function currentPending(hs) {
  return Array.isArray(hs?.pending) && hs.pending.length ? hs.pending[0] : null;
}

export function pushPending(hs, entry) {
  if (!Array.isArray(hs.pending)) hs.pending = [];
  if (!hs.pending.some((p) => p.source === entry.source && p.id === entry.id)) hs.pending.push(entry);
}

/** Validate a choice definition. Returns problems. */
export function validateChoice(def, where) {
  const errs = [];
  if (!def || typeof def !== 'object') return [`${where}: missing choice`];
  if (!def.prompt) errs.push(`${where}: choice needs a prompt`);
  if (!Array.isArray(def.options) || def.options.length < 2 || def.options.length > 3) errs.push(`${where}: choice needs 2-3 options`);
  const ids = new Set();
  for (const o of def.options || []) {
    if (!o?.id || !o?.label) errs.push(`${where}: option needs id and label`);
    if (ids.has(o?.id)) errs.push(`${where}: duplicate option ${o?.id}`);
    ids.add(o?.id);
    if (!Array.isArray(o?.beats) || !o.beats.length) errs.push(`${where}: option ${o?.id} needs reaction beats`);
    if (o?.affection !== undefined && !(Number.isInteger(o.affection) && Math.abs(o.affection) <= MAX_CHOICE_AFFECTION)) errs.push(`${where}: option ${o?.id} affection must be an integer within ±${MAX_CHOICE_AFFECTION}`);
  }
  return errs;
}
