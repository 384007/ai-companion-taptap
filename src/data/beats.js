/**
 * Beat helpers for scripted content (openings, heart events, greetings, episodes, choices).
 * A beat is { type:'narration'|'line', who?, text } (+ optional ifFlag / unlessFlag for callbacks to
 * earlier choices). who '@heroine' is resolved to the heroine's name at render time.
 */
export const n = (text, extra) => ({ type: 'narration', text, ...(extra || {}) });
export const h = (text, extra) => ({ type: 'line', who: '@heroine', text, ...(extra || {}) });
export const o = (who, text, extra) => ({ type: 'line', who, text, ...(extra || {}) });
