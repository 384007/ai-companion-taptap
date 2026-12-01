/**
 * Social graph (supplement 6): undirected "who knows whom" edges between heroines, from data packs
 * (data/social.js) plus optional `heroine.social` blocks on heroine modules / remote registry
 * entries. Pure and DOM-free. New heroines join by data only.
 *
 *   edge   { a, b, note, closeness 0..1 }
 *   label  vague descriptor of a heroine ("投行的人") for second-hand news
 */
import { clamp } from '../core/util.js';

export const DEFAULT_CLOSENESS = 0.5;

export const pairKey = (a, b) => [String(a), String(b)].sort().join('|');

/** Validate a pack / heroine block. Returns problems (strings); the graph skips bad edges. */
export function validateSocialPack(pack, { knownIds } = {}) {
  const errs = [];
  if (!pack || typeof pack !== 'object') return ['social pack: not an object'];
  const seen = new Set();
  for (const [i, e] of (pack.edges || []).entries()) {
    const where = `social edge #${i}`;
    if (!e?.a || !e?.b || typeof e.a !== 'string' || typeof e.b !== 'string') errs.push(`${where}: needs a and b`);
    else if (e.a === e.b) errs.push(`${where}: self edge ${e.a}`);
    else {
      const k = pairKey(e.a, e.b);
      if (seen.has(k)) errs.push(`${where}: duplicate edge ${k}`);
      seen.add(k);
      if (knownIds && (!knownIds.has(e.a) || !knownIds.has(e.b))) errs.push(`${where}: unknown heroine in ${k}`);
    }
    if (!e?.note || typeof e.note !== 'string') errs.push(`${where}: needs a note`);
    if (e?.closeness !== undefined && !(typeof e.closeness === 'number' && e.closeness > 0 && e.closeness <= 1)) errs.push(`${where}: closeness must be in (0, 1]`);
  }
  for (const [id, l] of Object.entries(pack.labels || {})) if (typeof l !== 'string' || !l.trim()) errs.push(`social label ${id}: must be a non-empty string`);
  return errs;
}

/**
 * @param {object[]} packs     data packs ({ labels, edges })
 * @param {object[]} heroines  heroine modules; `heroine.social = { label?, links?: [{ with, note, closeness? }] }`
 */
export function createSocialGraph({ packs = [], heroines = [] } = {}) {
  const edges = new Map(); // pairKey -> edge
  const adj = new Map(); // id -> Map(otherId -> edge)
  const labels = new Map();
  const addEdge = (a, b, note, closeness) => {
    if (!a || !b || a === b || typeof note !== 'string' || !note.trim()) return;
    const c = typeof closeness === 'number' && closeness > 0 ? clamp(closeness, 0.05, 1) : DEFAULT_CLOSENESS;
    const e = { a, b, note: note.trim(), closeness: c };
    edges.set(pairKey(a, b), e); // a later source wins per pair
    for (const [x, y] of [[a, b], [b, a]]) {
      if (!adj.has(x)) adj.set(x, new Map());
      adj.get(x).set(y, e);
    }
  };
  for (const p of packs) {
    for (const [id, l] of Object.entries(p?.labels || {})) if (typeof l === 'string' && l.trim()) labels.set(id, l.trim());
    for (const e of p?.edges || []) addEdge(e?.a, e?.b, e?.note, e?.closeness);
  }
  for (const h of heroines) {
    const s = h?.social;
    if (!h?.id || !s || typeof s !== 'object') continue;
    if (typeof s.label === 'string' && s.label.trim()) labels.set(h.id, s.label.trim());
    for (const l of Array.isArray(s.links) ? s.links : []) addEdge(h.id, l?.with, l?.note, l?.closeness);
  }

  const neighbors = (id) => [...(adj.get(id)?.keys() || [])];
  const edge = (a, b) => edges.get(pairKey(a, b)) || null;

  /** Mutual friends of a and b (c with edges a-c and c-b), best relay first. */
  function mutualFriends(a, b) {
    if (a === b) return [];
    const out = [];
    for (const [c, ea] of adj.get(a) || []) {
      if (c === b) continue;
      const eb = adj.get(c)?.get(b);
      if (eb) out.push({ via: c, closeness: ea.closeness * eb.closeness });
    }
    return out.sort((x, y) => y.closeness - x.closeness || x.via.localeCompare(y.via));
  }

  /**
   * How news about b reaches a through the graph: 'direct' (an edge), 'gossip' (one hop via a
   * mutual friend; closeness = the product along the path), or null (unconnected / further away).
   */
  function reach(a, b) {
    if (!a || !b || a === b) return null;
    const e = edge(a, b);
    if (e) return { channel: 'direct', closeness: e.closeness, note: e.note, via: null };
    const [best] = mutualFriends(a, b);
    return best ? { channel: 'gossip', closeness: best.closeness, note: '', via: best.via } : null;
  }

  /** Everyone within one hop of a (direct neighbours and friends of friends), with how. */
  function oneHop(a) {
    const out = new Map();
    for (const b of neighbors(a)) out.set(b, reach(a, b));
    for (const c of neighbors(a)) for (const b of neighbors(c)) if (b !== a && !out.has(b)) out.set(b, reach(a, b));
    return out;
  }

  return {
    get size() {
      return edges.size;
    },
    edges: () => [...edges.values()],
    ids: () => [...adj.keys()],
    neighbors,
    edge,
    connected: (a, b) => Boolean(edge(a, b)),
    mutualFriends,
    reach,
    oneHop,
    label: (id) => labels.get(id) || '朋友',
  };
}
