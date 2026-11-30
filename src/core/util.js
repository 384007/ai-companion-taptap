/** Small shared helpers. Pure, no DOM. */

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Local calendar day key, e.g. "2026-11-30". `now` is injectable for tests. */
export function dayKey(ts = Date.now()) {
  const d = new Date(ts);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** FNV-1a 32-bit string hash. */
export function hashStr(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Deterministic PRNG (mulberry32). */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = (arr, rnd = Math.random) => arr[Math.floor(rnd() * arr.length) % arr.length];

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Keep the last `n` items, unique by JSON identity, newest last. */
export function pushCapped(list, items, n) {
  const out = [...list];
  for (const it of items) {
    if (it === undefined || it === null || it === '') continue;
    const key = typeof it === 'string' ? it : JSON.stringify(it);
    const idx = out.findIndex((x) => (typeof x === 'string' ? x : JSON.stringify(x)) === key);
    if (idx >= 0) out.splice(idx, 1);
    out.push(it);
  }
  return out.slice(-n);
}

export function truncate(s, n) {
  s = String(s ?? '');
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
