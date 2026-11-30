/**
 * Keyword filter hooks. Lists come from config (compliance.inputBlocklist / outputBlocklist).
 * The `extraCheck` hook lets a platform moderation API be plugged in later without touching callers.
 */
export function createKeywordFilter(words = [], { maskChar = '＊', extraCheck } = {}) {
  const list = words.map((w) => String(w).toLowerCase()).filter(Boolean);
  const hitsIn = (text) => {
    const t = String(text ?? '').toLowerCase();
    return list.filter((w) => t.includes(w));
  };
  return {
    check(text) {
      const hits = hitsIn(text);
      const extra = extraCheck ? extraCheck(text) : null;
      if (extra && extra.ok === false) hits.push(...(extra.hits || ['external']));
      return { ok: hits.length === 0, hits };
    },
    mask(text) {
      let out = String(text ?? '');
      for (const w of list) {
        if (!w) continue;
        const re = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        out = out.replace(re, maskChar.repeat(w.length));
      }
      return out;
    },
  };
}

export function createFilters(complianceCfg, hooks = {}) {
  return {
    input: createKeywordFilter(complianceCfg.inputBlocklist, { maskChar: complianceCfg.maskChar, extraCheck: hooks.input }),
    output: createKeywordFilter(complianceCfg.outputBlocklist, { maskChar: complianceCfg.maskChar, extraCheck: hooks.output }),
  };
}
