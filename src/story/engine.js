/**
 * Story engine — orchestrates one player turn end to end:
 * compliance (input) -> wallet spend -> prompt build -> LLM (router) -> parse -> compliance (output)
 * -> affection (engine-owned) -> heart events -> memory update -> episode roll.
 *
 * It mutates the root save object it is given; the caller persists it. No DOM access.
 */
import { createHeroineSave } from '../core/schema.js';
import { dayKey, pushCapped, truncate } from '../core/util.js';
import { BLOCKED_INPUT_NARRATION } from '../compliance/guardrails.js';
import { buildTurnMessages, allowedScenes, MOOD_TAGS } from './promptBuilder.js';
import { parseStoryResponse } from './parser.js';
import { computeDelta, applyAffection, stageIndexFor } from './affection.js';
import { shouldCloseEpisode, rollEpisode } from './episodes.js';
import { unlock } from './gallery.js';

export const MAX_INPUT_CHARS = 200;

export function createStoryEngine({ cfg, llm, wallet, filters, getHeroine, now = () => Date.now() }) {
  const stages = cfg.affection.stages;
  const stageName = (hs) => stages[stageIndexFor(hs.affection, stages)].name;

  function heroineOrThrow(id) {
    const h = getHeroine(id);
    if (!h) throw new Error(`Unknown heroine: ${id}`);
    return h;
  }

  function ensure(save, heroineId) {
    const heroine = heroineOrThrow(heroineId);
    let hs = save.heroines[heroineId];
    if (!hs) hs = save.heroines[heroineId] = createHeroineSave(heroine, now());
    if (hs.stageIndex === -1) {
      // migrated save: recompute stage and silently unlock already-passed heart events
      hs.stageIndex = stageIndexFor(hs.affection, stages);
      for (const ev of heroine.heartEvents || []) if (ev.stage <= hs.stageIndex) unlock(hs, `${heroine.id}:${ev.id}`);
      if (hs.openingSeen) unlock(hs, `${heroine.id}:opening`);
    }
    if (!hs.episode.title) Object.assign(hs.episode, heroine.firstEpisode || { title: `第${hs.episode.index}话` });
    if (!hs.lastSceneTag) hs.lastSceneTag = heroine.opening.sceneTag;
    const today = dayKey(now());
    if (hs.daily.day !== today) hs.daily = { day: today, gained: 0, firstChatDone: false, greeted: false };
    wallet.refreshDaily(save.wallet);
    return hs;
  }

  /** Beats to show when the story screen opens: opening (first time), daily greeting, or resume. */
  function enter(save, heroineId) {
    const heroine = heroineOrThrow(heroineId);
    const hs = ensure(save, heroineId);
    save.lastHeroineId = heroineId;
    if (!hs.openingSeen) {
      hs.openingSeen = true;
      hs.daily.greeted = true; // the opening is today's greeting
      unlock(hs, `${heroine.id}:opening`);
      hs.lastSceneTag = heroine.opening.sceneTag;
      return { kind: 'opening', title: heroine.opening.title, beats: heroine.opening.beats, sceneTag: heroine.opening.sceneTag, moodTag: 'neutral' };
    }
    if (cfg.features.dailyGreeting && !hs.daily.greeted) {
      hs.daily.greeted = true;
      const idx = stageIndexFor(hs.affection, stages);
      const line = heroine.dailyGreetings?.[idx] || heroine.dailyGreetings?.[0] || '你来了。';
      return {
        kind: 'greeting',
        title: '今日问候',
        beats: [
          { type: 'narration', text: `新的一天。${heroine.name}看见你，${(heroine.mannerisms || ['冲你笑了笑'])[idx % (heroine.mannerisms?.length || 1)]}。` },
          { type: 'line', who: '@heroine', text: line },
        ],
        sceneTag: hs.lastSceneTag,
        moodTag: 'happy',
      };
    }
    const last = [...hs.turns].reverse().find((t) => t.role === 'heroine');
    const beats = last
      ? [...(last.narration ? [{ type: 'narration', text: last.narration }] : []), ...(last.dialogue || []).map((d) => ({ type: 'line', who: d.who, text: d.text }))]
      : [{ type: 'narration', text: `${heroine.name}还在原地，像是在等你开口。` }];
    return { kind: 'resume', title: '', beats, sceneTag: hs.lastSceneTag, moodTag: hs.lastMoodTag };
  }

  function normalizeWho(who, heroine) {
    return !who || who === heroine.name || who === '@heroine' || who === heroine.name.slice(1) ? '@heroine' : who;
  }

  async function sendTurn(save, heroineId, rawInput) {
    const heroine = heroineOrThrow(heroineId);
    const hs = ensure(save, heroineId);
    const input = String(rawInput ?? '').trim().slice(0, MAX_INPUT_CHARS);
    if (!input) return { ok: false, error: 'EMPTY' };

    const inCheck = filters.input.check(input);
    if (!inCheck.ok) {
      return { ok: true, blocked: true, beats: [{ type: 'narration', text: BLOCKED_INPUT_NARRATION }], sceneTag: hs.lastSceneTag, moodTag: 'neutral', affection: null, heartEvents: [], episode: null };
    }

    const receipt = wallet.spend(save.wallet, cfg.economy.costPerMessage);
    if (!receipt) return { ok: false, error: 'NO_TURNS' };

    const sName = stageName(hs);
    const { messages, tokens, included } = buildTurnMessages({ heroine, hs, input, cfg, stageName: sName });
    let raw;
    try {
      raw = await llm.ask(messages, { kind: 'turn', heroine, hs, input });
    } catch (err) {
      wallet.refund(save.wallet, receipt);
      return { ok: false, error: 'LLM_FAILED', detail: err?.message || String(err) };
    }

    const parsed = parseStoryResponse(raw, { heroineName: heroine.name });
    const narration = truncate(filters.output.mask(parsed.narration), cfg.story.responseMaxChars);
    const dialogue = parsed.dialogue.slice(0, 4).map((d) => ({ who: normalizeWho(d.who, heroine), text: truncate(filters.output.mask(d.text), 300) }));

    // affection: engine-owned
    const { delta, reasons } = computeDelta({ llmDelta: parsed.affectionDelta, input, heroine, hs, cfg: cfg.affection });
    hs.daily.firstChatDone = true;
    const aff = applyAffection(hs, delta, cfg.affection);

    // scene + mood validation
    const scenes = allowedScenes(heroine);
    const sceneTag = scenes.includes(parsed.sceneTag) ? parsed.sceneTag : hs.lastSceneTag;
    const moodTag = MOOD_TAGS.includes(parsed.moodTag) ? parsed.moodTag : 'neutral';
    hs.lastSceneTag = sceneTag;
    hs.lastMoodTag = moodTag;

    // long-term flags (tier c)
    for (const f of parsed.flagsSet.slice(0, 3)) {
      const key = truncate(f, 30);
      delete hs.bible.flags[key];
      hs.bible.flags[key] = true;
    }
    const flagKeys = Object.keys(hs.bible.flags);
    for (const k of flagKeys.slice(0, Math.max(0, flagKeys.length - cfg.story.bibleListMax * 2))) delete hs.bible.flags[k];
    if (parsed.flagsSet.length) hs.bible.facts = pushCapped(hs.bible.facts, parsed.flagsSet.slice(0, 1).map((f) => truncate(f, 40)), cfg.story.bibleListMax);

    // tier (a) memory
    const ts = now();
    const ep = hs.episode.index;
    hs.turns.push({ role: 'player', text: input, ts, ep });
    hs.turns.push({ role: 'heroine', text: dialogue.map((d) => d.text).join(' '), narration, dialogue: dialogue.map((d) => ({ who: d.who === '@heroine' ? heroine.name : d.who, text: d.text })), sceneTag, moodTag, ts, ep });
    if (hs.turns.length > cfg.story.storedTurnsMax) hs.turns.splice(0, hs.turns.length - cfg.story.storedTurnsMax);
    hs.episode.turnCount += 1;
    hs.stats.totalTurns += 1;

    // heart events
    const heartEvents = [];
    for (const idx of aff.crossed) {
      for (const ev of (heroine.heartEvents || []).filter((e) => e.stage === idx)) {
        const id = `${heroine.id}:${ev.id}`;
        if (unlock(hs, id)) heartEvents.push({ ...ev, galleryId: id, stageName: stages[idx].name });
      }
    }

    // infinite episodes
    let episode = null;
    const reason = shouldCloseEpisode(hs, parsed, cfg.story);
    if (reason) {
      const ask = (msgs, meta) => llm.ask(msgs, { ...meta, heroine, hs });
      episode = { reason, ...(await rollEpisode({ heroine, hs, cfg, ask, stageName: stageName(hs), hintSummary: parsed.episodeSummary, now: now() })) };
    }

    const beats = [...(narration ? [{ type: 'narration', text: narration }] : []), ...dialogue.map((d) => ({ type: 'line', who: d.who, text: d.text }))];
    return {
      ok: true,
      beats,
      sceneTag,
      moodTag,
      affection: { ...aff, reasons },
      stage: { index: hs.stageIndex, name: stages[hs.stageIndex].name, up: aff.crossed.length > 0 },
      heartEvents,
      episode,
      debug: { tokens, included, parseSource: parsed.source },
      balance: wallet.balance(save.wallet),
    };
  }

  return { ensure, enter, sendTurn, stageName };
}
