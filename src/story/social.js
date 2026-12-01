/**
 * Multi-heroine romance (supplement 6): cross-line social ledger, awareness, jealousy events,
 * encounters and the per-turn prompt slice. DOM-free; the story engine calls it.
 *
 * Ledger (save.social, cloud-synced with the rest of the save):
 *   heroines[id] = {
 *     stage, affection, updatedAt,          snapshot written by her own line whenever it saves
 *     milestone: { name, kind, weight, at } | null,   her latest milestone with the player
 *     jealousy 0..100, armed { probe, scene, confront }, lastDay (game day of the last decay),
 *     lastTrigger: { kind, from, channel, text, at } | null,
 *     seen { [otherId]: milestone.at }      rival milestones she has already reacted to
 *     known { [otherId]: { via: 'mention'|'encounter', at } }
 *     probe: text | null                    a sideways question for her next reply
 *     deferred: 'scene'|'confront' | null   a tier that fired on a busy turn, played on the next quiet one
 *     carry: { affection, cold, from, warm } | null   encounter consequences from another line
 *   }
 *   encounters[pairKey] = { day, at, count }  per-pair cooldown in game days
 *
 * Awareness: A reacts to B only when they are directly connected, B is one hop away through a
 * mutual friend (gossip), the player mentioned B while chatting with A, or an encounter brought B
 * in. What A perceives is always vague ("听说你最近和一位投行的人走得很近"), never numbers.
 *
 * Nothing here locks a line, ends a story or deletes data: the worst outcome is a short cold
 * period or an affection dip, both recoverable.
 */
import { clamp, dayKey, daysBetween, hashStr, seededRandom, pick, truncate } from '../core/util.js';
import { createSocialState, createLedgerEntry, seedSocialState } from '../core/schema.js';
import { createSocialGraph, pairKey } from './socialGraph.js';
import { toMentions } from './parser.js';
import { applyJealousy, decayJealousy, detectSoothe, perceptionDelta, sootheDelta, clampLlmDelta, tierIndex, TIER_NAMES } from './jealousy.js';
import { stageIndexFor, applyAffection } from './affection.js';
import { makePending, pushPending, currentPending } from './choices.js';
import { startCold, isCold } from './tension.js';

export { createSocialState, createLedgerEntry, seedSocialState, toMentions };

/** save.social, created / repaired in place (saves that bypassed migration, partial cloud data). */
export function ensureSocialState(save) {
  if (!save.social || typeof save.social !== 'object') save.social = createSocialState();
  const s = save.social;
  if (!s.heroines || typeof s.heroines !== 'object') s.heroines = {};
  if (!s.encounters || typeof s.encounters !== 'object') s.encounters = {};
  return s;
}

export function ledgerEntry(state, id) {
  let e = state.heroines[id];
  if (!e || typeof e !== 'object') e = state.heroines[id] = createLedgerEntry();
  const d = createLedgerEntry();
  for (const k of Object.keys(d)) if (e[k] === undefined) e[k] = d[k];
  return e;
}

const fill = (text, map) => String(text ?? '').replace(/\{(A|B|about|note)\}/g, (_, k) => map[k] ?? '');
const fillAll = (beats, map) => (beats || []).map((b) => ({ ...b, ...(b.text !== undefined ? { text: fill(b.text, map) } : {}), ...(b.who ? { who: fill(b.who, map) } : {}) }));

/**
 * @param {object}   p.cfg        config.social
 * @param {object[]} p.packs      social data packs (data/social.js)
 * @param {Function} p.heroines   () => current heroine list (registry); heroine.social blocks join the graph
 * @param {Function} p.getHeroine
 * @param {object[]} p.stages     config.affection.stages
 */
export function createSocialSystem({ cfg, packs = [], heroines = () => [], getHeroine, stages, now = () => Date.now(), affectionCfg = null }) {
  const pack = packs[0] || {};
  const tpl = (k) => packs.map((p) => p?.[k]).find(Boolean) || null;
  const phrases = tpl('statusPhrases') || ['认识了', '常常见面', '走得挺近', '走得很近', '关系很不一般'];
  let graph = null;
  let graphKey = '';

  function getGraph() {
    const list = heroines() || [];
    const key = list.map((h) => `${h.id}${h.social ? '*' : ''}`).join(',');
    if (!graph || key !== graphKey) {
      graph = createSocialGraph({ packs, heroines: list });
      graphKey = key;
    }
    return graph;
  }
  const nameOf = (id) => getHeroine(id)?.name || id;
  const today = () => dayKey(now());
  const enabled = () => cfg?.enabled !== false;

  /** How (and how strongly) A is aware of B, or null. */
  function awareness(state, a, b) {
    if (!a || !b || a === b) return null;
    const g = getGraph();
    const known = ledgerEntry(state, a).known?.[b];
    const edge = g.edge(a, b);
    if (known?.via === 'encounter') return { channel: 'encounter', closeness: edge?.closeness ?? cfg.mentionCloseness };
    const r = g.reach(a, b);
    if (r) return { channel: r.channel, closeness: r.closeness, via: r.via };
    if (known?.via === 'mention') return { channel: 'mention', closeness: cfg.mentionCloseness };
    return null;
  }

  /** What A vaguely heard about the player and B. Never numbers. */
  function aboutText(state, a, b, channel) {
    const e = ledgerEntry(state, b);
    const phrase = phrases[clamp(e.stage, 0, phrases.length - 1)];
    const label = getGraph().label(b);
    if (channel === 'gossip') return `听说你最近和一位${label}${phrase}`;
    if (channel === 'mention') return `你好像总提起${nameOf(b)}`;
    return `听说你最近和${nameOf(b)}${phrase}`;
  }

  /** Decay every heroine's jealousy up to today (other lines matter for encounters too). */
  function decayAll(state) {
    const t = today();
    for (const id of Object.keys(state.heroines)) decayJealousy(ledgerEntry(state, id), t, cfg);
  }

  /** Snapshot of her line (written whenever the line saves). */
  function snapshot(save, id, hs, milestone = null) {
    if (!enabled()) return null;
    const e = ledgerEntry(ensureSocialState(save), id);
    e.affection = clamp(Number(hs.affection) || 0, 0, 100);
    e.stage = stageIndexFor(e.affection, stages);
    e.updatedAt = now();
    if (milestone?.name) e.milestone = { name: truncate(milestone.name, 30), kind: milestone.kind || 'stage', weight: clamp(Number(milestone.weight) || 0, 0, 1), at: now() };
    return e;
  }

  /** Rival milestones A has not reacted to yet. Marks them seen. */
  function perceive(state, a, onlyIds = null) {
    const me = ledgerEntry(state, a);
    const cares = me.stage >= (cfg.minStageToCare ?? 1);
    let delta = 0;
    let trigger = null;
    for (const [b, e] of Object.entries(state.heroines)) {
      if (b === a || !e?.milestone || (onlyIds && !onlyIds.includes(b))) continue;
      if (me.seen[b] === e.milestone.at) continue;
      const aw = awareness(state, a, b);
      if (!aw) continue;
      me.seen[b] = e.milestone.at;
      if (!cares) continue;
      const d = perceptionDelta({ closeness: aw.closeness, weight: e.milestone.weight }, cfg);
      delta += d;
      if (!trigger || d > trigger.delta) trigger = { kind: 'milestone', from: b, channel: aw.channel, text: aboutText(state, a, b, aw.channel), milestone: e.milestone.name, delta: d, at: now() };
    }
    return { delta, trigger };
  }

  // ---------- events ----------

  /** Encounter partners for A: connected, both at stage ≥ minStage, one of them jealous enough, off cooldown. */
  function encounterCandidates(state, a) {
    const ec = cfg.encounter;
    const me = ledgerEntry(state, a);
    if (me.stage < ec.minStage) return [];
    const t = today();
    const g = getGraph();
    return g
      .neighbors(a)
      .map((b) => ({ b, e: ledgerEntry(state, b), edge: g.edge(a, b) }))
      .filter(({ b, e }) => e.stage >= ec.minStage && Math.max(me.jealousy, e.jealousy) >= ec.minJealousy && encounterReady(state, a, b, t))
      .sort((x, y) => Math.max(y.e.jealousy, me.jealousy) - Math.max(x.e.jealousy, me.jealousy) || y.edge.closeness - x.edge.closeness || x.b.localeCompare(y.b))
      .map(({ b, edge }) => ({ b, closeness: edge.closeness, note: edge.note }));
  }

  function encounterReady(state, a, b, t = today()) {
    const last = state.encounters[pairKey(a, b)];
    return !last?.day || daysBetween(last.day, t) >= cfg.encounter.cooldownDays;
  }

  function badAffection(j) {
    const [lo, hi] = cfg.badChoiceAffection; // e.g. [-5, -10]
    const k = clamp((j - cfg.tiers.scene) / Math.max(1, 100 - cfg.tiers.scene), 0, 1);
    return Math.round(lo + (hi - lo) * k);
  }

  /** A written jealousy scene (≥60) or confrontation (≥85) as beats + a blocking choice. */
  function sceneEvent(state, heroine, kind, { story }) {
    const def = tpl(kind === 'confront' ? 'confrontation' : 'jealousyScene');
    if (!def) return null;
    const me = ledgerEntry(state, heroine.id);
    const about = me.lastTrigger?.text || '听说你最近身边挺热闹的';
    const map = { A: heroine.name, about, B: me.lastTrigger?.from ? nameOf(me.lastTrigger.from) : '' };
    const options = def.options.map((o) => ({
      id: o.id,
      label: fill(o.label, map),
      beats: fillAll(o.beats, map),
      affection: o.bad ? badAffection(me.jealousy) : o.affection || 0,
      ...(o.cold ? { cold: true } : {}),
      ...(o.flag ? { flag: fill(o.flag, map) } : {}),
      social: { soothe: o.soothe || null, bad: Boolean(o.bad) },
    }));
    const choice = story ? { prompt: fill(def.prompt, map), options } : null;
    return { kind, title: def.title, beats: fillAll(def.beats, map), choice, with: me.lastTrigger?.from || null };
  }

  function encounterEvent(state, heroine, cand, { story }) {
    const def = tpl('encounter');
    if (!def || !story) return null;
    const a = heroine.id;
    const b = cand.b;
    const map = { A: heroine.name, B: nameOf(b), note: cand.note, about: '' };
    const options = def.options.map((o) => ({
      id: o.id,
      label: fill(o.label, map),
      beats: fillAll(o.beats, map),
      affection: o.effects.self.affection || 0,
      ...(o.effects.self.cold ? { cold: true } : {}),
      social: { encounter: b, jealousy: { [a]: o.effects.self.jealousy || 0, [b]: o.effects.other.jealousy || 0 }, carry: { [b]: { affection: o.effects.other.affection || 0, cold: Boolean(o.effects.other.cold) } } },
    }));
    const t = today();
    const k = pairKey(a, b);
    state.encounters[k] = { day: t, at: now(), count: (state.encounters[k]?.count || 0) + 1 };
    for (const [x, y] of [[a, b], [b, a]]) ledgerEntry(state, x).known[y] = { via: 'encounter', at: now() };
    return { kind: 'encounter', title: def.title, with: b, beats: fillAll(def.beats, map), choice: { prompt: fill(def.prompt, map), options } };
  }

  /** Turn a fired / deferred tier into an event (queues the blocking choice in story mode). */
  function eventFor(state, heroine, hs, tier, { story, identityFill, cand = null }) {
    const me = ledgerEntry(state, heroine.id);
    let ev = null;
    if (tier === 'encounter') ev = cand ? encounterEvent(state, heroine, cand, { story }) : null;
    else if (tier === 'probe') {
      const lines = tpl('probe') || [];
      const about = me.lastTrigger?.text || '听说你最近挺忙的';
      const beats = lines.length ? pick(lines, seededRandom(hashStr(`${heroine.id}|probe|${me.lastTrigger?.at || 0}`))) : [];
      ev = { kind: 'probe', title: '', beats: fillAll(beats, { A: heroine.name, about }), choice: null };
    } else if (tier === 'confront') {
      const [cand] = story ? encounterCandidates(state, heroine.id) : [];
      ev = cand ? encounterEvent(state, heroine, cand, { story }) : sceneEvent(state, heroine, 'confront', { story });
    } else if (tier === 'scene') ev = sceneEvent(state, heroine, 'scene', { story });
    if (!ev) return null;
    ev.beats = identityFill(ev.beats);
    if (ev.choice) {
      ev.choice.options = ev.choice.options.map((o) => ({ ...o, beats: identityFill(o.beats) }));
      pushPending(hs, makePending({ source: 'social', id: ev.with ? `${ev.kind}:${ev.with}` : ev.kind, def: ev.choice, blocking: true }));
    }
    return ev;
  }

  /** Encounter consequences from another line, applied when her line opens. */
  function applyCarry(state, heroine, hs, { story, coldTurns, identityFill }) {
    const me = ledgerEntry(state, heroine.id);
    const c = me.carry;
    if (!c) return [];
    me.carry = null;
    let d = Math.round(Number(c.affection) || 0);
    if (d > 0) {
      // never cross a stage threshold silently (heart events fire only on a crossing she plays)
      const next = stages.find((s) => s.min > hs.affection);
      if (next) d = Math.min(d, next.min - 1 - hs.affection);
    }
    if (d && affectionCfg) applyAffection(hs, Math.max(d, -hs.affection), affectionCfg);
    if (c.cold && story && !isCold(hs)) startCold(hs, 'choice', coldTurns);
    me.affection = hs.affection;
    me.stage = stageIndexFor(hs.affection, stages);
    const t = tpl('afterEncounter');
    const beats = t ? (c.affection > 0 && !c.cold ? t.warm : t.cool) : [];
    return identityFill(fillAll(beats, { A: heroine.name, B: nameOf(c.from) }));
  }

  // ---------- engine hooks ----------

  /**
   * Her line opens: carry-over from encounters, decay, perception of rival milestones (the global
   * snapshot), then at most one event. Returns { kind, title, beats, choice?, with? } or null.
   */
  function onOpen(save, heroine, hs, { story = null, coldTurns = 4, identityFill = (b) => b } = {}) {
    if (!enabled()) return null;
    const state = ensureSocialState(save);
    snapshot(save, heroine.id, hs);
    const carryBeats = applyCarry(state, heroine, hs, { story, coldTurns, identityFill });
    decayAll(state);
    const me = ledgerEntry(state, heroine.id);
    const p = perceive(state, heroine.id);
    if (p.trigger) me.lastTrigger = p.trigger;
    const r = p.delta ? applyJealousy(me, p.delta, cfg.tiers) : { fired: null };
    let tier = r.fired;
    if (!tier && me.deferred) tier = me.deferred;
    let ev = null;
    if (tier && (tier === 'probe' || !story || !currentPending(hs))) {
      me.deferred = null;
      ev = eventFor(state, heroine, hs, tier, { story, identityFill });
      if (tier === 'probe') me.probe = null; // asked right away
    } else if (tier) me.deferred = tier;
    if (!ev && !carryBeats.length) return null;
    return ev ? { ...ev, beats: [...carryBeats, ...ev.beats] } : { kind: 'carry', title: '', beats: carryBeats, choice: null };
  }

  /** Prompt slice for this turn, plus what the mock responder needs. */
  function beforeTurn(save, heroine) {
    if (!enabled()) return { text: '', meta: null };
    const state = ensureSocialState(save);
    decayAll(state);
    const s = slice(state, heroine.id);
    const others = (heroines() || []).filter((h) => h.id !== heroine.id).map((h) => ({ id: h.id, name: h.name }));
    return { text: renderSocialSlice(s, heroine), slice: s, meta: { names: others, probe: ledgerEntry(state, heroine.id).probe, tier: s?.tier || 0 } };
  }

  /** Resolve mention names (ids, full names, 2+ char given names) to other heroines. */
  function resolveMentions(names, selfId) {
    const list = heroines() || [];
    const out = [];
    for (const n of names) {
      const h = list.find((x) => x.id === n || x.name === n || (x.name.length >= 3 && x.name.slice(1) === n));
      if (h && h.id !== selfId && !out.includes(h.id)) out.push(h.id);
    }
    return out;
  }

  /** Engine-side mentions: a full name of another heroine in the player's input. */
  const mentionsIn = (input, selfId) => (heroines() || []).filter((h) => h.id !== selfId && h.name && String(input || '').includes(h.name)).map((h) => h.id);

  /**
   * After a reply: mentions (engine-detected + the validated `mention` field), soothing keywords,
   * the model's jealousyDelta (only when no engine event changed her jealousy this turn), tiers,
   * and — on a quiet story turn — a deferred scene or a probabilistic encounter.
   */
  function afterTurn(save, heroine, hs, { input = '', parsed = {}, story = null, quiet = false, seed = '', identityFill = (b) => b } = {}) {
    if (!enabled()) return { event: null, jealousy: null };
    const state = ensureSocialState(save);
    const me = ledgerEntry(state, heroine.id);
    me.probe = null; // this turn's prompt carried it
    const mentioned = [...new Set([...mentionsIn(input, heroine.id), ...resolveMentions(toMentions(parsed.mention), heroine.id)])];
    for (const b of mentioned) if (!me.known[b]) me.known[b] = { via: 'mention', at: now() };
    let delta = 0;
    let engineEvent = false;
    const p = mentioned.length ? perceive(state, heroine.id, mentioned) : { delta: 0 };
    if (p.trigger) {
      me.lastTrigger = { ...p.trigger, kind: 'mention' };
      delta += p.delta;
      engineEvent = true;
    } else if (mentioned.length && me.stage >= (cfg.minStageToCare ?? 1)) {
      me.lastTrigger = { kind: 'mention', from: mentioned[0], channel: 'mention', text: aboutText(state, heroine.id, mentioned[0], 'mention'), at: now() };
    }
    const soothe = me.jealousy > 0 ? detectSoothe(input, cfg) : null;
    if (soothe) {
      delta += sootheDelta(soothe, cfg);
      engineEvent = true;
    }
    // the model's suggestion counts only when no engine event changed her jealousy this turn,
    // and cannot raise it before she cares about the player
    let llm = engineEvent ? 0 : clampLlmDelta(parsed.jealousyDelta, cfg.llmDeltaMax);
    if (llm > 0 && me.stage < (cfg.minStageToCare ?? 1)) llm = 0;
    delta += llm;
    const r = delta ? applyJealousy(me, delta, cfg.tiers) : { before: me.jealousy, after: me.jealousy, delta: 0, fired: null };
    let event = null;
    if (r.fired === 'probe') {
      const lt = me.lastTrigger;
      me.probe = lt?.text || '听说你最近挺忙的';
    } else if (r.fired) me.deferred = r.fired;
    if (quiet && story && !currentPending(hs)) {
      if (me.deferred) {
        const tier = me.deferred;
        me.deferred = null;
        event = eventFor(state, heroine, hs, tier, { story, identityFill });
      } else {
        // probabilistic encounter (seeded, so a given turn always rolls the same)
        const [cand] = encounterCandidates(state, heroine.id);
        if (cand && seededRandom(hashStr(`${heroine.id}|${cand.b}|enc|${seed}`))() < cfg.encounter.chance) event = eventFor(state, heroine, hs, 'encounter', { story, identityFill, cand });
      }
    }
    return { event, jealousy: { before: r.before, after: r.after, delta: r.delta, fired: r.fired, source: engineEvent ? 'engine' : llm ? 'llm' : 'none' }, mentioned };
  }

  /** Effects of a social choice option (jealousy scene / confrontation / encounter). */
  function applyChoice(save, heroine, opt) {
    if (!enabled() || !opt?.social) return null;
    const state = ensureSocialState(save);
    const s = opt.social;
    const me = ledgerEntry(state, heroine.id);
    if (s.soothe) applyJealousy(me, sootheDelta(s.soothe, cfg), cfg.tiers);
    for (const [id, d] of Object.entries(s.jealousy || {})) {
      const e = ledgerEntry(state, id);
      const r = applyJealousy(e, d, cfg.tiers);
      if (r.fired && r.fired !== 'probe') e.deferred = r.fired;
      else if (r.fired === 'probe') e.probe = e.lastTrigger?.text || `听说你和${heroine.name}挺熟的`;
      if (id !== heroine.id && d > 0) e.lastTrigger = { kind: 'encounter', from: heroine.id, channel: 'encounter', text: `你那天和${heroine.name}走得那么近`, at: now() };
    }
    for (const [id, c] of Object.entries(s.carry || {})) {
      const e = ledgerEntry(state, id);
      const prev = e.carry || { affection: 0, cold: false };
      e.carry = { affection: clamp((prev.affection || 0) + (c.affection || 0), -10, 10), cold: Boolean(prev.cold || c.cold), from: heroine.id };
      // the global snapshot reflects it right away; her own thread catches up when her line opens
      e.affection = clamp(e.affection + Math.min(0, c.affection || 0), 0, 100);
      e.stage = stageIndexFor(e.affection, stages);
    }
    return { jealousy: me.jealousy };
  }

  // ---------- prompt slice ----------

  /**
   * What goes into her prompt: only rivals directly connected to her (names + vague status) the
   * player has some progress with, second-hand news she heard (gossip one hop away, mentions,
   * encounters), her jealousy tier and last trigger. null when there is nothing to say.
   */
  function slice(state, a) {
    const g = getGraph();
    const me = ledgerEntry(state, a);
    const rivals = [];
    const heard = [];
    for (const [b, e] of Object.entries(state.heroines)) {
      if (b === a || !(e.stage >= 1 || e.milestone)) continue;
      const edge = g.edge(a, b);
      if (edge) {
        rivals.push({ id: b, name: nameOf(b), note: edge.note, status: aboutText(state, a, b, 'direct') });
        continue;
      }
      const aw = awareness(state, a, b);
      if (aw) heard.push({ id: b, channel: aw.channel, text: aboutText(state, a, b, aw.channel) });
    }
    const tier = tierIndex(me.jealousy, cfg.tiers);
    if (!rivals.length && !heard.length && !tier && !me.probe) return null;
    return { rivals, heard, tier, tierName: TIER_NAMES[tier], lastTrigger: me.lastTrigger ? { kind: me.lastTrigger.kind, text: me.lastTrigger.text } : null, probe: me.probe || null };
  }

  return { get graph() {
    return getGraph();
  }, awareness, aboutText, snapshot, perceive, onOpen, beforeTurn, afterTurn, applyChoice, slice: (save, id) => slice(ensureSocialState(save), id), encounterCandidates: (save, id) => encounterCandidates(ensureSocialState(save), id), encounterReady: (save, a, b) => encounterReady(ensureSocialState(save), a, b), resolveMentions, entry: (save, id) => ledgerEntry(ensureSocialState(save), id), pack };
}

const TIER_RULES = [
  '她并不在意，或者装作不在意。',
  '她有点在意：嘴上说不在意，偶尔旁敲侧击地问一句。',
  '她在吃醋：语气略冷、话变少、会追问，但仍在等玩家哄她。',
  '她醋意很浓：会直接说出自己在意，要玩家给个说法。',
];

/** Render the slice as one system-prompt block ('' when there is nothing to inject). */
export function renderSocialSlice(s, heroine) {
  if (!s) return '';
  const name = heroine?.name || '她';
  const lines = [`【社交圈 · ${name}只知道大概，不知道细节，绝不说出具体数字】`];
  for (const r of s.rivals) lines.push(`- ${r.name}（${r.note}）：${r.status}`);
  if (s.heard.length) lines.push(`她私下听来的：${s.heard.map((h) => h.text).join('；')}`);
  lines.push(`【${name}的醋意 · ${s.tierName}】${TIER_RULES[s.tier] || TIER_RULES[0]}${s.lastTrigger?.text ? `（最近让她在意的：${s.lastTrigger.text}）` : ''}`);
  if (s.probe) lines.push(`【本轮】在对白里自然地旁敲侧击一句：“${s.probe}”，点到为止。`);
  lines.push('醋意只能是恋爱喜剧式的小别扭：可以酸、可以别扭、可以追问，不报复、不黑化、不威胁；玩家真诚安抚就会缓和。');
  return lines.join('\n');
}
