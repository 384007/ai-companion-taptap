/**
 * Spoken-text extraction for heroine voice messages（语音条）. Pure, no DOM.
 *
 * Voice speaks her DIALOGUE, not narration:
 *   1. status-header lines ([...] / 【...】 at the start of a line), markdown markers and asterisks
 *      are stripped first;
 *   2. quoted segments (「…」 and “…”) are picked and joined in order;
 *   3. with no quoted dialogue, the first two sentences of the message are used instead;
 *   4. stage directions in parentheses （…） are dropped, whitespace collapsed, capped at
 *      VOICE_MAX_CHARS (the server-side cap). An empty result -> null (no voice UI).
 */

export const VOICE_MAX_CHARS = 300;
export const VOICE_CHARS_PER_SECOND = 4.5;

const QUOTED = /「([^「」]*)」|“([^“”]*)”/g;
const SENTENCE = /[^。！？!?…\n]+(?:[。！？!?]+[”」』）)]*|…+[”」』）)]*|(?=\n)|$)/g;

/** Remove status headers, markdown and asterisks; keeps line breaks. */
export function stripMarkup(text) {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) =>
      line
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1') // markdown links / images -> their text
        .replace(/^\s*(?:[[【][^\]】\n]*[\]】]\s*)+/, '') // status header(s) at the start of a line
        .replace(/^\s{0,3}(?:#{1,6}\s+|>\s?|[-+]\s+|\d+\.\s+)+/, '') // heading / quote / list markers
        .replace(/`+/g, '')
        .replace(/~~/g, '')
        .replace(/\*+/g, '')
        .replace(/__/g, '')
        .trim(),
    )
    .filter(Boolean)
    .join('\n');
}

const dropDirections = (s) => s.replace(/（[^（）]*）|\([^()]*\)/g, '');

function finish(s, maxChars) {
  const t = dropDirections(s).replace(/\s+/g, ' ').trim();
  if (!t || !/[\p{L}\p{N}]/u.test(t)) return null;
  const chars = Array.from(t);
  return chars.length > maxChars ? chars.slice(0, maxChars).join('').trim() : t;
}

/** Quoted dialogue segments, in order (empty segments skipped). */
export function quotedSegments(text) {
  const out = [];
  for (const m of String(text ?? '').matchAll(QUOTED)) {
    const seg = (m[1] ?? m[2] ?? '').trim();
    if (seg) out.push(seg);
  }
  return out;
}

/** The first `n` sentences of a text. */
export function firstSentences(text, n = 2) {
  const list = (String(text ?? '').match(SENTENCE) || []).map((s) => s.trim()).filter(Boolean);
  return list.slice(0, n).join('');
}

/**
 * What she says aloud in a story message, or null when there is nothing to speak.
 * `wholeIsDialogue`: the message is already a dialogue line (a heroine 'line' beat), so without
 * quotes the whole line is spoken instead of the two-sentence fallback.
 */
export function extractSpokenText(text, { maxChars = VOICE_MAX_CHARS, wholeIsDialogue = false } = {}) {
  const clean = stripMarkup(text);
  if (!clean) return null;
  const quoted = quotedSegments(clean);
  if (quoted.length) return finish(quoted.join(' '), maxChars);
  return finish(wholeIsDialogue ? clean.replace(/\n+/g, ' ') : firstSentences(clean, 2), maxChars);
}

/** True for a beat spoken by the heroine herself (not narration, not another character, not the player). */
export function isHeroineLine(beat, heroine) {
  if (!beat || beat.type !== 'line') return false;
  return !beat.who || beat.who === '@heroine' || (heroine && beat.who === heroine.name);
}

/** Spoken text for a beat shown in the dialog box; null for narration / other speakers / nothing to say. */
export function spokenTextForBeat(beat, heroine, opts = {}) {
  if (!isHeroineLine(beat, heroine)) return null;
  return extractSpokenText(beat.text, { ...opts, wholeIsDialogue: true });
}

/** Duration estimate in whole seconds before the audio metadata is known (~4.5 chars/sec). */
export function estimateSeconds(text, cps = VOICE_CHARS_PER_SECOND) {
  const n = Array.from(String(text ?? '').replace(/[\s，。！？、；：…—,.!?;:]/g, '')).length;
  return Math.max(1, Math.ceil(n / cps));
}

/**
 * Engine helper: copy of `beats` with `voice: true` on the heroine's lines.
 *   which = 'all'   -> every heroine line (heart-event scenes)
 *   which = 'last'  -> the closing heroine line (prologue / opening)
 *   which = 'first' -> the first heroine line (first reply after a stage-up)
 * Returns { beats, marked } where marked = number of lines flagged.
 */
export function flagVoiceLines(beats, heroine, which = 'all') {
  const out = (beats || []).map((b) => ({ ...b }));
  const idx = out.map((b, i) => (isHeroineLine(b, heroine) && spokenTextForBeat(b, heroine) ? i : -1)).filter((i) => i >= 0);
  const pick = which === 'last' ? idx.slice(-1) : which === 'first' ? idx.slice(0, 1) : idx;
  for (const i of pick) out[i].voice = true;
  return { beats: out, marked: pick.length };
}
