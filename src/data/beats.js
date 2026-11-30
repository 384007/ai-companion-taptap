/**
 * Beat helpers for scripted content (openings, heart events, greetings).
 * A beat is { type:'narration'|'line', who?, text }. who '@heroine' is resolved to the heroine's name at render time.
 */
export const n = (text) => ({ type: 'narration', text });
export const h = (text) => ({ type: 'line', who: '@heroine', text });
export const o = (who, text) => ({ type: 'line', who, text });
