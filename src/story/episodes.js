/**
 * Infinite episode engine.
 * An episode has { index, title, goal, hook, turnCount }. When it closes the engine:
 *   1. requests an episode summary + bible updates from the LLM (local fallback if that fails),
 *   2. stores the summary (tier b), merges bible updates (tier c), folds overflow into the chronicle,
 *   3. requests a seed for the next episode (title/goal/hook) built from the bible + open hooks
 *      (falls back to the heroine's episodeSeeds, cycled with an escalating index — never runs out).
 */
import { parseJsonLoose } from './parser.js';
import { buildSummaryMessages, buildSeedMessages } from './promptBuilder.js';
import { pushCapped, truncate } from '../core/util.js';

export function shouldCloseEpisode(hs, parsed, storyCfg) {
  const n = hs.episode.turnCount;
  if (n >= storyCfg.episodeLength) return 'length';
  if (parsed?.episodeSummary && n >= storyCfg.episodeMinLength) return 'arc_complete';
  return null;
}

export function episodeTurns(hs) {
  return hs.turns.filter((t) => t.ep === hs.episode.index);
}

export function localSummary(heroine, hs, turns) {
  const said = turns.filter((t) => t.role === 'player').map((t) => truncate(t.text, 16)).slice(-3);
  const goal = hs.episode.goal ? `围绕“${truncate(hs.episode.goal, 24)}”，` : '';
  return truncate(`${goal}你与${heroine.name}度过了一段时光。你说过：${said.join('、') || '……'}。`, 120);
}

export function localSeed(heroine, hs) {
  const seeds = heroine.episodeSeeds || [];
  const next = hs.episode.index + 1;
  if (!seeds.length) return { title: `第${next}话`, goal: `与${heroine.name}共度新的一天`, hook: '' };
  const i = (next - 2 + seeds.length) % seeds.length;
  const lap = Math.floor((next - 2) / seeds.length);
  const s = seeds[i];
  const openHook = hs.bible.openHooks[hs.bible.openHooks.length - 1];
  return {
    title: lap > 0 ? `${s.title}·${['续', '再', '新', '又'][lap % 4]}` : s.title,
    goal: s.goal,
    hook: lap > 0 && openHook ? openHook : s.hook,
  };
}

function mergeBible(bible, upd, storyCfg) {
  if (!upd || typeof upd !== 'object') return;
  const max = storyCfg.bibleListMax;
  const arr = (v) => (Array.isArray(v) ? v.map((x) => truncate(String(x), 60)).filter(Boolean) : []);
  bible.relationships = pushCapped(bible.relationships, arr(upd.relationships), max);
  bible.facts = pushCapped(bible.facts, arr(upd.facts), max);
  bible.promises = pushCapped(bible.promises, arr(upd.promises), max);
  const resolved = new Set(arr(upd.resolvedHooks));
  bible.openHooks = pushCapped(bible.openHooks.filter((x) => !resolved.has(x)), arr(upd.openHooks), max);
}

function foldOverflow(hs, storyCfg) {
  while (hs.episodes.length > storyCfg.summariesStoredMax) {
    const old = hs.episodes.shift();
    const add = `第${old.index}话${old.title}：${truncate(old.summary, 40)}`;
    const chron = hs.bible.chronicle ? `${hs.bible.chronicle}｜${add}` : add;
    hs.bible.chronicle = chron.length > storyCfg.chronicleMaxChars ? chron.slice(chron.length - storyCfg.chronicleMaxChars) : chron;
  }
}

/**
 * Close the current episode and open the next one. Mutates `hs`.
 * @param {object} p
 * @param {(messages, meta) => Promise<string>} p.ask  LLM call returning raw text
 */
export async function rollEpisode({ heroine, hs, cfg, ask, stageName, hintSummary, now = Date.now(), story = null, identity = null, nextSeed = null }) {
  const storyCfg = cfg.story;
  const turns = episodeTurns(hs);
  const closing = { ...hs.episode };

  let summary = '';
  let title = closing.title;
  let summarySource = 'llm';
  try {
    const raw = await ask(buildSummaryMessages({ heroine, hs, episodeTurns: turns }), { kind: 'summary', episode: closing, turns });
    const { value } = parseJsonLoose(raw);
    if (value?.episodeSummary) {
      summary = truncate(String(value.episodeSummary), 160);
      if (value.title && !closing.title) title = truncate(String(value.title), 12);
      mergeBible(hs.bible, value.bibleUpdates, storyCfg);
    }
  } catch {
    /* fall through to local summary */
  }
  if (!summary) {
    summary = hintSummary ? truncate(hintSummary, 160) : localSummary(heroine, hs, turns);
    summarySource = 'local';
  }
  if (closing.hook) hs.bible.openHooks = pushCapped(hs.bible.openHooks, [truncate(closing.hook, 60)], storyCfg.bibleListMax);

  hs.episodes.push({ index: closing.index, title, summary, closedAt: now, turns: closing.turnCount });
  foldOverflow(hs, storyCfg);

  let seed = nextSeed ? { title: nextSeed.title, goal: nextSeed.goal, hook: nextSeed.hook } : null;
  let seedSource = nextSeed ? 'script' : 'llm';
  if (!seed) try {
    const raw = await ask(buildSeedMessages({ heroine, hs, stageName, story, identity }), { kind: 'seed', nextIndex: closing.index + 1 });
    const { value } = parseJsonLoose(raw);
    if (value?.title && value?.goal) seed = { title: truncate(String(value.title), 12), goal: truncate(String(value.goal), 60), hook: truncate(String(value.hook || ''), 60) };
  } catch {
    /* fall through */
  }
  if (!seed) {
    seed = localSeed(heroine, hs);
    seedSource = 'local';
  }

  hs.episode = { index: closing.index + 1, title: seed.title, goal: seed.goal, hook: seed.hook, turnCount: 0, startedAt: now };
  return { closed: hs.episodes[hs.episodes.length - 1], opened: { ...hs.episode }, summarySource, seedSource };
}
