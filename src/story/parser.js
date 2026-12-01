/**
 * Defensive structured-response parser.
 * Expected: { narration, dialogue:[{who,text}], affectionDelta, sceneTag, moodTag, episodeSummary?, flagsSet?[], suggestions?[],
 *            photo?:{source:'library'|'live',hint}, video?:{source:'library',hint},
 *            mention?: string|string[] (another woman the player mentioned), jealousyDelta?: int }
 *
 * Pipeline: strip code fences -> isolate outer object -> JSON.parse -> string-aware repair -> field regex
 * salvage -> raw text as narration (with "名字：台词" lines lifted into dialogue).
 */

export function stripFences(raw) {
  let s = String(raw ?? '').trim();
  const fence = s.match(/```(?:json|JSON|javascript)?\s*([\s\S]*?)(?:```|$)/);
  if (fence && fence[1].includes('{')) s = fence[1].trim();
  return s.replace(/^\uFEFF/, '');
}

function isolateObject(s) {
  const start = s.indexOf('{');
  if (start < 0) return null;
  const end = s.lastIndexOf('}');
  return end > start ? s.slice(start, end + 1) : s.slice(start); // may be truncated
}

/** String-aware repair: escape raw newlines in strings, drop trailing commas, quote bare keys, close open structures. */
export function repairJson(s) {
  let out = '';
  const stack = [];
  let inStr = false;
  let quote = '"';
  let esc = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) {
        out += c;
        esc = false;
        continue;
      }
      if (c === '\\') {
        out += c;
        esc = true;
        continue;
      }
      if (c === quote) {
        inStr = false;
        out += '"';
        continue;
      }
      if (c === '\n') {
        out += '\\n';
        continue;
      }
      if (c === '\r') continue;
      if (c === '\t') {
        out += '\\t';
        continue;
      }
      if (c === '"' && quote === "'") {
        out += '\\"';
        continue;
      }
      out += c;
      continue;
    }
    if (c === '"' || c === "'") {
      inStr = true;
      quote = c;
      out += '"';
      continue;
    }
    if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') {
      out = out.replace(/,\s*$/, '');
      if (stack.length) stack.pop();
    }
    out += c;
  }
  if (inStr) out += '"';
  out = out.replace(/,\s*$/, '');
  // a dangling key with no value, e.g. {"a":1,"b"
  out = out.replace(/,\s*"[^"]*"\s*:?\s*$/, '');
  out = out.replace(/:\s*$/, ': null');
  while (stack.length) out += stack.pop();
  // bare keys:  {narration: "..."}  ->  {"narration": "..."}
  out = out.replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":');
  // trailing commas before closers that survived (e.g. inside nested)
  out = out.replace(/,(\s*[}\]])/g, '$1');
  // Chinese full-width colon used as separator after a quoted key
  out = out.replace(/"\s*：\s*/g, '": ');
  return out;
}

function tryParse(s) {
  try {
    const v = JSON.parse(s);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}

/** Parse any loosely-JSON LLM output into an object, or null. */
export function parseJsonLoose(raw) {
  const s = stripFences(raw);
  const obj = isolateObject(s);
  if (!obj) return { value: null, repaired: false };
  const direct = tryParse(obj);
  if (direct) return { value: direct, repaired: false };
  const fixed = tryParse(repairJson(obj));
  if (fixed) return { value: fixed, repaired: true };
  return { value: null, repaired: false };
}

function salvageFields(s) {
  const str = (k) => {
    const m = s.match(new RegExp(`["']?${k}["']?\\s*[:：]\\s*["“]([^"”]*)`));
    return m ? m[1] : undefined;
  };
  const num = (k) => {
    const m = s.match(new RegExp(`["']?${k}["']?\\s*[:：]\\s*["']?([+-]?\\d+)`));
    return m ? Number(m[1]) : undefined;
  };
  const narration = str('narration');
  const dialogue = [];
  const dRe = /["']?who["']?\s*:\s*["']([^"']+)["']\s*,\s*["']?text["']?\s*:\s*["']([^"']*)/g;
  let m;
  while ((m = dRe.exec(s))) dialogue.push({ who: m[1], text: m[2] });
  if (narration === undefined && !dialogue.length) return null;
  const sug = s.match(/["']?suggestions["']?\s*[:：]\s*\[([^\]]*)/);
  const suggestions = sug ? [...sug[1].matchAll(/["“']([^"”']+)["”']/g)].map((x) => x[1]) : undefined;
  return { narration, dialogue, affectionDelta: num('affectionDelta'), sceneTag: str('sceneTag'), moodTag: str('moodTag'), suggestions };
}

/** Plain text fallback: "名字：台词" lines become dialogue, the rest narration. */
function fromPlainText(s, heroineName) {
  const narration = [];
  const dialogue = [];
  for (const line of s.split(/\n+/).map((x) => x.trim()).filter(Boolean)) {
    const m = line.match(/^([^\s：:]{1,8})[：:]\s*[「“"]?(.+?)[」”"]?$/);
    if (m && !/^(narration|旁白)$/i.test(m[1])) dialogue.push({ who: m[1], text: m[2] });
    else narration.push(line.replace(/^(旁白|narration)[：:]\s*/i, ''));
  }
  if (!dialogue.length && narration.length && heroineName) {
    // a single quoted utterance is most likely her speech
    const q = narration.join('').match(/^[「“"](.+)[」”"]$/);
    if (q) return { narration: '', dialogue: [{ who: heroineName, text: q[1] }] };
  }
  return { narration: narration.join('\n'), dialogue };
}

function normDialogue(d, heroineName) {
  if (!d) return [];
  if (typeof d === 'string') return d.trim() ? [{ who: heroineName, text: d.trim() }] : [];
  if (!Array.isArray(d)) d = [d];
  return d
    .map((x) => {
      if (typeof x === 'string') return { who: heroineName, text: x };
      if (!x || typeof x !== 'object') return null;
      const who = x.who ?? x.speaker ?? x.name ?? x.role ?? heroineName;
      const text = x.text ?? x.line ?? x.content ?? x.say ?? '';
      return { who: String(who || heroineName), text: String(text) };
    })
    .filter((x) => x && x.text.trim())
    .map((x) => ({ who: x.who.trim(), text: x.text.trim().replace(/^[「“"](.*)[」”"]$/, '$1') }));
}

function toNumber(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.round(v);
  const m = String(v ?? '').match(/[+-]?\d+/);
  return m ? Number(m[0]) : 0;
}

function toFlags(v) {
  if (!v) return [];
  if (Array.isArray(v)) return v.map(String).map((s) => s.trim()).filter(Boolean);
  if (typeof v === 'object') return Object.keys(v).filter((k) => v[k]);
  return String(v).split(/[,，]/).map((s) => s.trim()).filter(Boolean);
}

export const SUGGESTIONS_MAX = 5; // parse a few spares; the engine filters and shows at most 3
export const SUGGESTION_MAX_CHARS = 30;

/**
 * Suggested replies: 2-3 short first-person lines (up to SUGGESTIONS_MAX are kept as candidates). Accepts an array of strings or {text}/{label}
 * objects, or a newline/"|" separated string. Absent or malformed -> [].
 */
export function toSuggestions(v) {
  if (v === undefined || v === null || v === '') return [];
  let list = v;
  if (typeof v === 'string') list = v.split(/\n+|[|｜]/);
  if (!Array.isArray(list)) list = [list];
  const out = [];
  for (const x of list) {
    let t = typeof x === 'string' ? x : x && typeof x === 'object' ? x.text ?? x.label ?? x.content ?? '' : '';
    t = String(t)
      .replace(/^\s*(?:\d+[.、)]|[-*•])\s*/, '')
      .replace(/^[「“"](.*)[」”"]$/, '$1')
      .trim();
    if (!t) continue;
    if (t.length > SUGGESTION_MAX_CHARS) t = t.slice(0, SUGGESTION_MAX_CHARS - 1) + '…';
    if (!out.includes(t)) out.push(t);
    if (out.length >= SUGGESTIONS_MAX) break;
  }
  return out;
}

export const PHOTO_SOURCES = ['library', 'live'];
export const VIDEO_SOURCES = ['library']; // no video generation: library entries only
export const MEDIA_HINT_MAX_CHARS = 80;

/**
 * Optional media request of a reply: { source, hint } or null. Anything malformed is ignored
 * silently: not an object, unknown source, hint missing / not a string / empty / too long /
 * not a printable-ASCII (English) phrase.
 */
export function toMediaRequest(v, { sources = PHOTO_SOURCES, maxChars = MEDIA_HINT_MAX_CHARS } = {}) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const source = typeof v.source === 'string' ? v.source.trim().toLowerCase() : '';
  if (!sources.includes(source)) return null;
  if (typeof v.hint !== 'string') return null;
  const hint = v.hint.replace(/\s+/g, ' ').trim();
  if (!hint || hint.length > maxChars || !/^[\x20-\x7E]+$/.test(hint) || !/[a-z]/i.test(hint)) return null;
  return { source, hint };
}

/** Validated `mention` names from a reply (strings only, at most 3, each ≤ 20 chars). */
export function toMentions(v) {
  const list = Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v];
  const out = [];
  for (const x of list) {
    const s = typeof x === 'string' ? x : x && typeof x === 'object' && typeof (x.name ?? x.id) === 'string' ? x.name ?? x.id : '';
    const t = s.trim();
    if (t && t.length <= 20 && !out.includes(t)) out.push(t);
    if (out.length >= 3) break;
  }
  return out;
}

/** Optional jealousyDelta of a reply: an integer, or null when absent / malformed (the engine clamps it). */
export function toJealousyDelta(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'number' ? v : /^\s*[+-]?\d+\s*$/.test(String(v)) ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.round(n) : null;
}

/**
 * @returns {{narration:string, dialogue:{who:string,text:string}[], affectionDelta:number, sceneTag:string,
 *            moodTag:string, episodeSummary:string, flagsSet:string[], suggestions:string[],
 *            photo:{source:'library'|'live',hint:string}|null, video:{source:'library',hint:string}|null,
 *            mention:string[], jealousyDelta:number|null,
 *            source:'json'|'repaired'|'salvaged'|'text'}}
 */
export function parseStoryResponse(raw, { heroineName = '' } = {}) {
  const text = String(raw ?? '');
  const { value, repaired } = parseJsonLoose(text);
  let obj = value;
  let source = repaired ? 'repaired' : 'json';
  if (!obj) {
    obj = salvageFields(stripFences(text));
    source = 'salvaged';
  }
  if (!obj) {
    const cleaned = stripFences(text).replace(/```/g, '').trim();
    obj = fromPlainText(cleaned, heroineName);
    source = 'text';
  }
  const result = {
    narration: String(obj.narration ?? obj.narrative ?? obj.旁白 ?? '').trim(),
    dialogue: normDialogue(obj.dialogue ?? obj.dialogues ?? obj.lines, heroineName),
    affectionDelta: toNumber(obj.affectionDelta ?? obj.affection ?? 0),
    sceneTag: String(obj.sceneTag ?? obj.scene ?? '').trim(),
    moodTag: String(obj.moodTag ?? obj.mood ?? '').trim(),
    episodeSummary: String(obj.episodeSummary ?? '').trim(),
    flagsSet: toFlags(obj.flagsSet ?? obj.flags),
    suggestions: toSuggestions(obj.suggestions ?? obj.replies ?? obj.options),
    photo: toMediaRequest(obj.photo),
    video: toMediaRequest(obj.video, { sources: VIDEO_SOURCES }),
    mention: toMentions(obj.mention ?? obj.mentions),
    jealousyDelta: toJealousyDelta(obj.jealousyDelta),
    source,
  };
  if (!result.narration && !result.dialogue.length) {
    result.narration = stripFences(text).slice(0, 600) || '……';
    result.source = 'text';
  }
  return result;
}
