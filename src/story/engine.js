/**
 * Story engine — orchestrates one player turn end to end:
 * compliance (input) -> wallet spend -> prompt build -> LLM (router) -> parse -> compliance (output)
 * -> affection (engine-owned) -> heart events -> memory update -> episode roll.
 *
 * It mutates the root save object it is given; the caller persists it. No DOM access.
 *
 * Threads (V2): every call takes an optional `{ storyId }`.
 *   - without storyId: character mode (V1 free chat), thread = save.heroines[heroineId]
 *   - with storyId:    story mode, thread = save.stories[storyId] — same shape plus the player's
 *                      identity, which is injected into every turn's prompt, and a scripted prologue.
 *
 * Voice messages（语音条）: the engine marks voice-worthy heroine lines with `voice: true` — the
 * daily greeting line, heart-event scene lines, the closing line of the prologue / opening, and the
 * first heroine reply after a stage-up (cue kept in `hs.voiceCue` until that reply arrives).
 *
 * Photo / video messages (supplement 5): a reply's optional `photo` / `video` field becomes a media
 * beat. Library requests are resolved inside the turn; a live photo request is returned as
 * `photoRequest` and resolved afterwards by `deliverPhoto` (the conversation never waits for it).
 *
 * Social circle (supplement 6, optional `social` = story/social.js createSocialSystem): every line
 * writes its snapshot to save.social when it changes, reads the global snapshot when it opens
 * (`enter` -> result.social: probing / jealousy scene / encounter), gets a compact social slice in
 * its prompt each turn, and reports mentions / jealousyDelta back (sendTurn -> result.social).
 * Jealousy scenes and encounters are blocking choices with source 'social' (story mode only).
 */
import { createHeroineSave, createStorySave } from '../core/schema.js';
import { dayKey, pushCapped, truncate } from '../core/util.js';
import { BLOCKED_INPUT_NARRATION } from '../compliance/guardrails.js';
import { buildTurnMessages, allowedScenes, MOOD_TAGS } from './promptBuilder.js';
import { parseStoryResponse } from './parser.js';
import { computeDelta, applyAffection, stageIndexFor } from './affection.js';
import { shouldCloseEpisode, rollEpisode } from './episodes.js';
import { unlock } from './gallery.js';
import { normalizeIdentity, resolveIdentity, defaultIdentity, fillBeats, fillTokens, normalizePlayerNote } from './identity.js';
import { introsOf, introOf, startersOf } from './intros.js';
import { newlyMetEndings } from './endings.js';
import { initWorld, advanceWorld, renderStatus } from './status.js';
import { createTurnsGate } from '../economy/turns.js';
import { setKeyFlag, filterBeats, makePending, publicChoice, currentPending, pushPending, MAX_CHOICE_AFFECTION } from './choices.js';
import { isCold, startCold, endCold, coldScale, updateCold, findTension } from './tension.js';
import { sessionMood, pickSurprise } from './mood.js';
import { episodeById, scriptedEpisodes, scriptedEpisodeFields, evaluateEpisode, noteInput } from './scripted.js';
import { clamp } from '../core/util.js';
import { unlockContext, pickSceneMedia, pickGreetingVideo, markSeen } from './media.js';
import { TURNS_EXHAUSTED } from '../llm/openaiProvider.js';
import { flagVoiceLines } from '../voice/spoken.js';
import { pickLibraryMedia, mockLivePhoto, chatMediaView, mediaBeat, withPhotoChip } from './chatMedia.js';

export const MAX_INPUT_CHARS = 200;

export function createStoryEngine({ cfg, llm, wallet, turns, filters, getHeroine, getStory = () => null, now = () => Date.now(), sessionId, getMedia = () => null, chatPhotos = null, social = null }) {
  const stages = cfg.affection.stages;
  const session = String(sessionId ?? now());
  const tcfg = cfg.tension;
  const gate = turns || createTurnsGate({ authority: 'local', wallet, cost: cfg.economy.costPerMessage });
  const stageName = (hs) => stages[stageIndexFor(hs.affection, stages)].name;

  function heroineOrThrow(id) {
    const h = getHeroine(id);
    if (!h) throw new Error(`Unknown heroine: ${id}`);
    return h;
  }

  function storyOrThrow(storyId, heroineId) {
    const story = getStory(storyId);
    if (!story) throw new Error(`Unknown story: ${storyId}`);
    if (heroineId && story.heroineId !== heroineId) throw new Error(`Story ${storyId} belongs to ${story.heroineId}, not ${heroineId}`);
    return story;
  }

  /** Resolve { heroine, story|null, hs } for a call; creates the thread on first use. */
  function resolve(save, heroineId, opts = {}) {
    const heroine = heroineOrThrow(heroineId);
    const story = opts.storyId ? storyOrThrow(opts.storyId, heroineId) : null;
    let hs;
    if (story) {
      if (!save.stories) save.stories = {};
      hs = save.stories[story.id];
      if (!hs) hs = save.stories[story.id] = createStorySave(story, heroine, now(), introOf(story, opts.introId));
      // defaults for threads saved before these fields existed
      if (!Array.isArray(hs.lastSuggestions)) hs.lastSuggestions = [];
      if (typeof hs.playerNote !== 'string') hs.playerNote = '';
      if (!Array.isArray(hs.endings)) hs.endings = [];
      if (!hs.introId) hs.introId = introOf(story)?.id || '';
      if (hs.world === undefined) hs.world = null;
      // gameplay state (supplement 2); threads from earlier builds get defaults
      if (!Array.isArray(hs.pending)) hs.pending = [];
      if (!Array.isArray(hs.keyFlags)) hs.keyFlags = [];
      if (!hs.events || typeof hs.events !== 'object') hs.events = {};
      if (!hs.choices || typeof hs.choices !== 'object') hs.choices = {};
      if (!hs.scriptLog || typeof hs.scriptLog !== 'object') hs.scriptLog = {};
      if (hs.cold === undefined) hs.cold = null;
      if (!hs.episode.scriptId && !hs.episodes.length && !hs.turns.length && scriptedEpisodes(story).length) {
        const intro = introOf(story, hs.introId);
        Object.assign(hs.episode, scriptedEpisodeFields(scriptedEpisodes(story)[0]), intro?.firstEpisode || {});
      }
    } else {
      hs = save.heroines[heroineId];
      if (!hs) hs = save.heroines[heroineId] = createHeroineSave(heroine, now());
    }
    return { heroine, story, hs };
  }

  /** Public shape of a media entry for results / the UI. */
  const mediaView = (e) => (e ? { id: e.id, url: e.url, kind: e.kind, scene: e.scene, mood: e.mood || null, poster: e.poster || null, title: e.title || '' } : null);

  /**
   * Photo for a scene from her media library (scene tag + mood), or null -> the UI keeps the
   * portrait. Showing it collects 'gallery' entries.
   */
  function mediaFor(save, heroineId, { sceneTag, mood, seed = '' } = {}) {
    const lib = getMedia(heroineId);
    if (!lib?.size) return null;
    const e = pickSceneMedia(lib, { sceneTag, mood, ctx: unlockContext(save, heroineId, stages), seed: `${heroineId}|${seed}` });
    if (e) markSeen(save, heroineId, e.id);
    return mediaView(e);
  }

  /** A specific library entry by id (heart events, scripted beats), or null. */
  function mediaById(save, heroineId, id) {
    const e = id ? getMedia(heroineId)?.byId?.get(id) : null;
    if (e) markSeen(save, heroineId, e.id);
    return mediaView(e);
  }

  /** Stage behaviour prompt: story override > heroine override > config default. */
  function behaviourFor(idx, heroine, story) {
    return story?.stageBehaviour?.[idx] || heroine.stageBehaviour?.[idx] || stages[idx]?.behaviour || '';
  }

  /** Everything the prompt needs about the game state of this turn. */
  function playState(heroine, story, hs) {
    const idx = stageIndexFor(hs.affection, stages);
    const mood = sessionMood(hs, heroine, session);
    return {
      stage: stages[idx],
      behaviour: behaviourFor(idx, heroine, story),
      mood,
      cold: story && isCold(hs) ? { turnsLeft: hs.cold.turnsLeft, reason: hs.cold.reason, tone: heroine.coldTone || '' } : null,
      keyFlags: [...(hs.keyFlags || [])],
    };
  }

  /** Resolved identity for prompts: nickname + role + the player note（设定卡）. */
  const identityOf = (story, hs) => (story ? { ...resolveIdentity(story, hs.identity), note: hs.playerNote || '' } : null);

  function statusOf(story, heroine, hs, sceneTag = hs.lastSceneTag, moodTag = hs.lastMoodTag) {
    return story && hs.world ? renderStatus({ storyId: story.id, world: hs.world, sceneTag, moodTag, heroine }) : null;
  }

  function ensure(save, heroineId, opts = {}) {
    const { heroine, story, hs } = resolve(save, heroineId, opts);
    if (hs.stageIndex === -1) {
      // migrated save: recompute stage and silently unlock already-passed heart events
      hs.stageIndex = stageIndexFor(hs.affection, stages);
      for (const ev of heroine.heartEvents || []) if (ev.stage <= hs.stageIndex) unlock(hs, `${heroine.id}:${ev.id}`);
      if (hs.openingSeen) unlock(hs, `${heroine.id}:opening`);
    }
    if (!hs.episode.title) Object.assign(hs.episode, heroine.firstEpisode || { title: `第${hs.episode.index}话` });
    if (!hs.lastSceneTag) hs.lastSceneTag = story?.prologue?.sceneTag || heroine.opening.sceneTag;
    const today = dayKey(now());
    if (hs.daily.day !== today) hs.daily = { day: today, gained: 0, firstChatDone: false, greeted: false };
    wallet.refreshDaily(save.wallet);
    return hs;
  }

  /** Story-mode convenience: the thread of a story, created on first use. */
  function ensureStory(save, storyId) {
    const story = storyOrThrow(storyId);
    return ensure(save, story.heroineId, { storyId });
  }

  /**
   * Save the player's identity for a story (from the setup screen, or defaults when skipped).
   * Returns { ok, identity, errors }; nothing is stored when validation fails.
   */
  function setIdentity(save, storyId, input = {}) {
    const story = storyOrThrow(storyId);
    const hs = ensureStory(save, storyId);
    const res = normalizeIdentity(story, input, filters);
    if (res.ok) hs.identity = res.identity;
    return res;
  }

  /** Pick the starting scenario before the prologue plays. Returns { ok, intro, error? }. */
  function setIntro(save, storyId, introId) {
    const story = storyOrThrow(storyId);
    const intro = introsOf(story).find((i) => i.id === introId);
    if (!intro) return { ok: false, error: 'UNKNOWN_INTRO' };
    const hs = ensure(save, story.heroineId, { storyId, introId });
    if (hs.openingSeen) return { ok: hs.introId === introId, intro: introOf(story, hs.introId), error: hs.introId === introId ? undefined : 'ALREADY_STARTED' };
    hs.introId = intro.id;
    hs.lastSceneTag = intro.sceneTag;
    const first = intro.firstEpisode || story.firstEpisode || heroineOrThrow(story.heroineId).firstEpisode;
    if (first && !hs.turns.length) Object.assign(hs.episode, first);
    return { ok: true, intro };
  }

  /** Save the player note（设定卡）for a story. Returns { ok, note, errors }. */
  function setPlayerNote(save, storyId, text) {
    const hs = ensureStory(save, storyId);
    const res = normalizePlayerNote(text, filters);
    if (res.ok) hs.playerNote = res.note;
    return res;
  }

  /** Record and return endings this story thread has newly met. */
  function checkEndings(save, storyId) {
    const story = storyOrThrow(storyId);
    const hs = ensureStory(save, storyId);
    const met = newlyMetEndings(story, hs, { stages, heroineId: story.heroineId });
    for (const e of met) hs.endings.push({ id: e.id, at: now(), episode: hs.episode.index });
    const who = identityOf(story, hs);
    return met.map((e) => ({ ...e, storyId: story.id, beats: fillBeats(e.beats, who) }));
  }

  /**
   * The scripted prologue: the chosen intro's world beats, then the heroine's opening beats (the
   * first meeting), with {{nickname}} / {{role}} filled from the player's identity. Pure: the story
   * detail page renders the same beats as a preview.
   */
  function prologueBeats(story, heroine, resolved, intro = introOf(story)) {
    const beats = fillBeats(intro.beats, resolved);
    const last = [...beats].reverse().find((b) => b.type === 'scene')?.sceneTag || intro.sceneTag;
    if (heroine.opening.sceneTag && heroine.opening.sceneTag !== last) beats.push({ type: 'scene', sceneTag: heroine.opening.sceneTag });
    return [...beats, ...flagVoiceLines(fillBeats(heroine.opening.beats, resolved), heroine, 'last').beats];
  }

  /**
   * Beats to show when the story screen opens.
   *   story mode:     prologue (first time), then daily greeting / resume
   *   character mode: opening (first time), then daily greeting / resume
   * Every result carries `suggestions` (reply chips to show once the beats finish).
   */
  function enterBase(save, heroineId, opts = {}) {
    const { heroine, story } = resolve(save, heroineId, opts);
    const hs = ensure(save, heroineId, opts);
    save.lastHeroineId = heroineId;
    if (story) save.lastStoryId = story.id;
    if (story && !hs.openingSeen) {
      if (!hs.identity) hs.identity = defaultIdentity(story);
      const resolved = identityOf(story, hs);
      const intro = introOf(story, hs.introId);
      hs.introId = intro.id;
      hs.openingSeen = true;
      hs.daily.greeted = true;
      unlock(hs, `${heroine.id}:opening`);
      hs.world = initWorld({ intro, now: now() });
      const status = statusOf(story, heroine, hs, intro.sceneTag, 'neutral');
      hs.lastSceneTag = heroine.opening.sceneTag;
      const suggestions = startersOf(story, intro).map((t) => fillTokens(t, resolved)).slice(0, 3);
      hs.lastSuggestions = suggestions;
      return { kind: 'prologue', title: intro.title || story.title, introId: intro.id, beats: prologueBeats(story, heroine, resolved, intro), sceneTag: intro.sceneTag, moodTag: 'neutral', suggestions, status };
    }
    if (story && !hs.world) hs.world = initWorld({ intro: { ...introOf(story, hs.introId), sceneTag: hs.lastSceneTag }, now: now() });
    const suggestions = [...(hs.lastSuggestions || [])];
    const status = statusOf(story, heroine, hs);
    if (!hs.openingSeen) {
      hs.openingSeen = true;
      hs.daily.greeted = true; // the opening is today's greeting
      unlock(hs, `${heroine.id}:opening`);
      hs.lastSceneTag = heroine.opening.sceneTag;
      return { kind: 'opening', title: heroine.opening.title, beats: flagVoiceLines(heroine.opening.beats, heroine, 'last').beats, sceneTag: heroine.opening.sceneTag, moodTag: 'neutral', suggestions };
    }
    const pending = publicChoice(currentPending(hs));
    if (cfg.features.dailyGreeting && !hs.daily.greeted) {
      hs.daily.greeted = true;
      const idx = stageIndexFor(hs.affection, stages);
      const line = heroine.dailyGreetings?.[idx] || heroine.dailyGreetings?.[0] || '你来了。';
      const mood = sessionMood(hs, heroine, session);
      // daily ritual: a small turn bonus for the first open of the day (server mode: the server decides)
      const bonus = gate.authority === 'local' ? cfg.economy.dailyGreetingTurns || 0 : 0;
      if (bonus) save.wallet.bonus = (save.wallet.bonus || 0) + bonus;
      return {
        kind: 'greeting',
        title: '今日问候',
        beats: [
          { type: 'narration', text: `新的一天。${heroine.name}看见你，${(heroine.mannerisms || ['冲你笑了笑'])[idx % (heroine.mannerisms?.length || 1)]}。` },
          ...(mood?.greeting ? [{ type: 'narration', text: mood.greeting }] : []),
          { type: 'line', who: '@heroine', text: line, voice: true },
        ],
        sceneTag: hs.lastSceneTag,
        moodTag: 'happy',
        suggestions,
        status,
        bonus,
        mood: mood ? { id: mood.id, name: mood.name } : null,
        pending,
        media: mediaFor(save, heroineId, { sceneTag: hs.lastSceneTag, mood: 'happy', seed: `greet|${hs.daily.day}` }),
        video: (() => {
          const lib = getMedia(heroineId);
          const v = lib?.size ? pickGreetingVideo(lib, { sceneTag: hs.lastSceneTag, ctx: unlockContext(save, heroineId, stages), seed: `${heroineId}|${hs.daily.day}` }) : null;
          if (v) markSeen(save, heroineId, v.id);
          return mediaView(v);
        })(),
      };
    }
    const last = [...hs.turns].reverse().find((t) => t.role === 'heroine');
    const beats = last
      ? [...(last.narration ? [{ type: 'narration', text: last.narration }] : []), ...(last.dialogue || []).map((d) => ({ type: 'line', who: d.who, text: d.text }))]
      : [{ type: 'narration', text: `${heroine.name}还在原地，像是在等你开口。` }];
    if (last?.media?.length) beats.push(...last.media.map(mediaBeat));
    return { kind: 'resume', title: '', beats, sceneTag: hs.lastSceneTag, moodTag: hs.lastMoodTag, suggestions, status, pending, media: mediaFor(save, heroineId, { sceneTag: hs.lastSceneTag, mood: hs.lastMoodTag, seed: `resume|${hs.stats.totalTurns}` }) };
  }

  /** Identity templating for social beats; character mode has no identity, so she says 你. */
  const socialFill = (story, hs) => (beats) => filterBeats(fillBeats(beats, identityOf(story, hs) || { nickname: '你', roleName: '' }), hs);

  /** Public shape of a social event (beats + the choice the UI should offer). */
  const publicSocial = (ev, hs) =>
    ev ? { kind: ev.kind, title: ev.title || '', with: ev.with || null, withName: ev.with ? getHeroine(ev.with)?.name || '' : '', beats: ev.beats || [], choice: ev.choice ? publicChoice(currentPending(hs)) : null } : null;

  /** The heaviest milestone of a turn / choice (stage first reached, heart event, ending), or null. */
  function milestoneOf({ stage, heartEvents = [], endings = [] }) {
    const w = cfg.social?.milestoneWeights || { stage: [0, 0.25, 0.5, 0.75, 1], ending: 1 };
    const list = [];
    if (stage?.first) list.push({ name: `关系进入「${stage.name}」`, kind: 'stage', weight: w.stage[stage.index] ?? 0.5 });
    for (const ev of heartEvents) list.push({ name: ev.title, kind: 'heart', weight: w.stage[ev.stage] ?? 0.5 });
    for (const e of endings) list.push({ name: e.title, kind: 'ending', weight: w.ending ?? 1 });
    return list.sort((a, b) => b.weight - a.weight)[0] || null;
  }

  /**
   * Beats to show when the story screen opens (see enterBase), plus the social circle: her line
   * reads the global snapshot and may open with probing, a jealousy scene or an encounter.
   */
  function enter(save, heroineId, opts = {}) {
    const res = enterBase(save, heroineId, opts);
    if (!social) return res;
    const { heroine, story } = resolve(save, heroineId, opts);
    const hs = ensure(save, heroineId, opts);
    if (res.kind === 'prologue' || res.kind === 'opening') {
      social.snapshot(save, heroineId, hs);
      return res;
    }
    const ev = social.onOpen(save, heroine, hs, { story, coldTurns: tcfg.coldTurns, identityFill: socialFill(story, hs) });
    return ev ? { ...res, social: publicSocial(ev, hs), pending: publicChoice(currentPending(hs)) } : res;
  }

  function normalizeWho(who, heroine) {
    return !who || who === heroine.name || who === '@heroine' || who === heroine.name.slice(1) ? '@heroine' : who;
  }

  /** Suggested replies: masked, never blocked input, never a repeat of what the player just said. */
  function cleanSuggestions(list, input) {
    const out = [];
    for (const raw of list || []) {
      // blocklist first (a chip is sent verbatim as player input), then mask as a second layer
      if (!filters.input.check(raw).ok) continue;
      const t = truncate(filters.output.mask(raw), 30);
      if (!t || t === input || out.includes(t)) continue;
      out.push(t);
    }
    return out.slice(0, 3);
  }

  async function sendTurn(save, heroineId, rawInput, opts = {}) {
    const { heroine, story } = resolve(save, heroineId, opts);
    const hs = ensure(save, heroineId, opts);
    const input = String(rawInput ?? '').trim().slice(0, MAX_INPUT_CHARS);
    if (!input) return { ok: false, error: 'EMPTY' };

    const inCheck = filters.input.check(input);
    if (!inCheck.ok) {
      return { ok: true, blocked: true, beats: [{ type: 'narration', text: BLOCKED_INPUT_NARRATION }], sceneTag: hs.lastSceneTag, moodTag: 'neutral', affection: null, heartEvents: [], episode: null, suggestions: [...(hs.lastSuggestions || [])] };
    }

    // a blocking scene (heart event / tension) replaces free chat until its choice is made
    const pendingNow = story ? currentPending(hs) : null;
    if (pendingNow?.blocking) return { ok: false, error: 'CHOICE_PENDING', choice: publicChoice(pendingNow), beats: [], suggestions: [] };

    const receipt = gate.spend(save, cfg.economy.costPerMessage);
    if (!receipt) return { ok: false, error: 'NO_TURNS', source: 'local' };
    // typing instead of picking drops an optional choice point
    if (pendingNow && !pendingNow.blocking) {
      hs.pending.shift();
      hs.choices[`${pendingNow.source}:${pendingNow.id}`] = 'skipped';
    }

    const sName = stageName(hs);
    const identity = identityOf(story, hs);
    if (story && !hs.world) hs.world = initWorld({ intro: { ...introOf(story, hs.introId), sceneTag: hs.lastSceneTag }, now: now() });
    const play = playState(heroine, story, hs);
    const sp = social ? social.beforeTurn(save, heroine) : null;
    const { messages, tokens, included } = buildTurnMessages({ heroine, hs, input, cfg, stageName: sName, story, identity, status: statusOf(story, heroine, hs)?.text || '', play, social: sp ? sp.text : null });
    let raw;
    try {
      raw = await llm.ask(messages, { kind: 'turn', heroine, hs, input, story, identity, cold: play.cold, mood: play.mood, ...(sp?.meta ? { social: sp.meta } : {}) });
    } catch (err) {
      gate.refund(save, receipt);
      if (err?.code === TURNS_EXHAUSTED) {
        gate.noteServerBalance(err.data?.balance ?? 0);
        return { ok: false, error: 'NO_TURNS', source: 'server', info: err.data || null };
      }
      return { ok: false, error: 'LLM_FAILED', detail: err?.message || String(err) };
    }

    const parsed = parseStoryResponse(raw, { heroineName: heroine.name });
    const narration = truncate(filters.output.mask(parsed.narration), cfg.story.responseMaxChars);
    const dialogue = parsed.dialogue.slice(0, 4).map((d) => ({ who: normalizeWho(d.who, heroine), text: truncate(filters.output.mask(d.text), 300) }));

    // affection: engine-owned
    const computed = computeDelta({ llmDelta: parsed.affectionDelta, input, heroine, hs, cfg: cfg.affection });
    const reasons = [...computed.reasons];
    const delta = story ? coldScale(computed.delta, hs, tcfg) : computed.delta;
    if (delta !== computed.delta) reasons.push('cold');
    hs.daily.firstChatDone = true;
    const stageBefore = stageIndexFor(hs.affection, stages);
    const aff = applyAffection(hs, delta, cfg.affection);
    const cold = story ? updateCold(hs, { delta: aff.delta, input, heroine, t: tcfg }) : { state: 'none' };
    if (cold.state === 'ended') cold.beats = filterBeats(fillBeats(heroine.coldRecovery?.beats || [{ type: 'narration', text: `${heroine.name}的语气终于软了下来。` }], identity), hs);
    if (cold.state === 'started') cold.beats = filterBeats(fillBeats(heroine.coldStart?.beats || [{ type: 'narration', text: `${heroine.name}没有再说话，气氛一下子冷了下来。` }], identity), hs);
    if (story && hs.episode.scriptId) {
      hs.episode.gained = (hs.episode.gained || 0) + aff.delta;
      noteInput(episodeById(story, hs.episode.scriptId), hs, input);
    }

    // scene + mood validation
    const scenes = allowedScenes(heroine);
    const sceneTag = scenes.includes(parsed.sceneTag) ? parsed.sceneTag : hs.lastSceneTag;
    const moodTag = MOOD_TAGS.includes(parsed.moodTag) ? parsed.moodTag : 'neutral';
    const prevSceneTag = hs.lastSceneTag;
    hs.lastSceneTag = sceneTag;

    // in-world clock + status header (story mode)
    let status = null;
    if (story && hs.world) {
      const newDay = Boolean(hs.world.nextDay);
      delete hs.world.nextDay;
      advanceWorld(hs.world, { sceneTag, prevSceneTag, minutesPerTurn: cfg.story.minutesPerTurn, newEpisode: newDay });
      status = statusOf(story, heroine, hs, sceneTag, moodTag);
    }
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
    const heroTurn = { role: 'heroine', text: dialogue.map((d) => d.text).join(' '), narration, dialogue: dialogue.map((d) => ({ who: d.who === '@heroine' ? heroine.name : d.who, text: d.text })), sceneTag, moodTag, ts, ep, ...(status ? { status: status.text } : {}) };
    hs.turns.push(heroTurn);
    if (hs.turns.length > cfg.story.storedTurnsMax) hs.turns.splice(0, hs.turns.length - cfg.story.storedTurnsMax);
    hs.episode.turnCount += 1;
    hs.stats.totalTurns += 1;

    // photo / video messages: library now, live afterwards (deliverPhoto)
    const { beats: mediaBeats, photoRequest } = turnMedia(save, heroineId, hs, parsed, { sceneTag, moodTag, ts, storyId: story?.id || null, turnRecord: heroTurn });

    // heart events (story mode: a scripted scene with a real choice that replaces free chat)
    const heartEvents = triggerHeartEvents(hs, heroine, story, aff.crossed, identity, save);

    // tension: jealousy / misunderstanding scenes from her data
    let tension = null;
    if (story && !heartEvents.length) {
      const ts = findTension(heroine, hs, { input, stageIndex: hs.stageIndex, stages, cooldownTurns: tcfg.tensionCooldownTurns });
      if (ts) {
        hs.lastTensionTurn = hs.stats.totalTurns;
        if (!Array.isArray(hs.tensionsSeen)) hs.tensionsSeen = [];
        if (!hs.tensionsSeen.includes(ts.id)) hs.tensionsSeen.push(ts.id);
        if (ts.choice) pushPending(hs, makePending({ source: 'tension', id: ts.id, def: ts.choice, blocking: true }));
        tension = { id: ts.id, kind: ts.kind, title: ts.title || '', beats: filterBeats(fillBeats(ts.beats, identity), hs), choice: ts.choice ? publicChoice(currentPending(hs)) : null };
      }
    }

    // episodes: written episodes close on goal / stall; generated ones on length / arc
    let episode = null;
    const ask = (msgs, meta) => llm.ask(msgs, { ...meta, heroine, hs, story, identity });
    if (story && hs.episode.scriptId) episode = await closeScripted(hs, heroine, story, identity, ask, parsed.episodeSummary);
    else {
      const reason = shouldCloseEpisode(hs, parsed, cfg.story);
      if (reason) {
        episode = { reason, ...(await rollEpisode({ heroine, hs, cfg, ask, stageName: stageName(hs), hintSummary: parsed.episodeSummary, now: now(), story, identity })) };
        if (hs.world) hs.world.nextDay = true; // the next episode starts on a new in-world day
      }
    }

    // written choice point inside the current episode (offered alongside free input)
    let choicePoint = null;
    const curEp = story ? episodeById(story, hs.episode.scriptId) : null;
    if (curEp?.choicePoint && !hs.episode.choiceOffered && !episode && hs.episode.turnCount >= curEp.choicePoint.atTurn && !currentPending(hs)) {
      hs.episode.choiceOffered = true;
      pushPending(hs, makePending({ source: 'episode', id: `${curEp.id}`, def: curEp.choicePoint, blocking: false }));
      choicePoint = publicChoice(currentPending(hs));
    }

    // surprise: only on an otherwise quiet turn
    let surprise = null;
    if (story && !heartEvents.length && !tension && !choicePoint && !episode && cold.state === 'none') {
      const sp = pickSurprise(heroine, hs, { stageIndex: hs.stageIndex, stages, mood: play.mood, chance: cfg.surprise.chance, cooldownTurns: cfg.surprise.cooldownTurns, seed: `${story.id}|${session}` });
      if (sp) {
        hs.lastSurpriseTurn = hs.stats.totalTurns;
        if (!Array.isArray(hs.surprisesSeen)) hs.surprisesSeen = [];
        hs.surprisesSeen.push(sp.id);
        if (sp.choice && !currentPending(hs)) pushPending(hs, makePending({ source: 'surprise', id: sp.id, def: sp.choice, blocking: false }));
        surprise = { id: sp.id, title: sp.title, beats: filterBeats(fillBeats(sp.beats, identity), hs), choice: sp.choice ? publicChoice(currentPending(hs)) : null };
      }
    }

    // endings: checked periodically, and whenever the stage changes or an episode closes
    let endings = [];
    const every = Math.max(1, cfg.story.endingCheckEvery || 1);
    if (story?.endings?.length && (hs.stats.totalTurns % every === 0 || aff.crossed.length || episode)) endings = checkEndings(save, story.id);

    // the stage result also records the peak stage, so it is computed exactly once
    const stageRes = stageResult(stageBefore, hs, aff);

    // social circle: snapshot this line, then mentions / soothing / jealousyDelta and, on a quiet
    // story turn, a deferred jealousy scene or an encounter
    let socialEvent = null;
    let socialDebug = null;
    if (social) {
      social.snapshot(save, heroineId, hs, milestoneOf({ stage: stageRes, heartEvents, endings }));
      const quiet = Boolean(story) && !heartEvents.length && !tension && !choicePoint && !episode && !surprise && !endings.length && !currentPending(hs);
      const sr = social.afterTurn(save, heroine, hs, { input, parsed, story, quiet, seed: `${session}|${hs.stats.totalTurns}`, identityFill: socialFill(story, hs) });
      socialEvent = publicSocial(sr.event, hs);
      socialDebug = { jealousy: sr.jealousy, mentioned: sr.mentioned };
    }

    const cleaned = cleanSuggestions(parsed.suggestions, input);
    const chipCtx = { totalTurns: hs.stats.totalTurns, lastPhotoTurn: hs.lastPhotoTurn, lastChipTurn: hs.lastPhotoChipTurn, input, context: dialogue.map((d) => d.text).join(' '), cm: cfg.chatMedia };
    const suggestions = cfg.chatMedia ? withPhotoChip(cleaned, chipCtx) : cleaned;
    if (cfg.chatMedia && suggestions.includes(cfg.chatMedia.photoChip) && !cleaned.includes(cfg.chatMedia.photoChip)) hs.lastPhotoChipTurn = hs.stats.totalTurns;
    hs.lastSuggestions = suggestions;

    const beats = [...consumeVoiceCue(hs, heroine, [...(narration ? [{ type: 'narration', text: narration }] : []), ...dialogue.map((d) => ({ type: 'line', who: d.who, text: d.text }))], aff.crossed), ...mediaBeats];
    return {
      ok: true,
      suggestions,
      photoRequest,
      status,
      endings,
      beats,
      sceneTag,
      moodTag,
      affection: { ...aff, reasons },
      stage: stageRes,
      heartEvents,
      episode,
      cold,
      tension,
      choicePoint,
      surprise,
      social: socialEvent,
      mood: play.mood ? { id: play.mood.id, name: play.mood.name } : null,
      pending: publicChoice(currentPending(hs)),
      media: mediaFor(save, heroineId, { sceneTag, mood: moodTag, seed: `turn|${hs.stats.totalTurns}` }),
      debug: { tokens, included, parseSource: parsed.source, ...(socialDebug ? { social: socialDebug } : {}) },
      balance: gate.balance(save),
    };
  }

  const chatMediaOn = () => cfg.chatMedia?.enabled !== false;
  const hintAllowed = (hint) => filters.input.check(hint).ok && filters.output.check(hint).ok;

  /** Record a delivered media message on its heroine turn and note when she last sent a photo. */
  function recordMedia(hs, turnRecord, view) {
    if (turnRecord) turnRecord.media = [...(turnRecord.media || []), view];
    if (view.kind === 'photo') hs.lastPhotoTurn = hs.stats.totalTurns;
  }

  /**
   * Media of one reply. `photo.source === 'library'` and `video` are picked from her library with
   * the supplement-3 rules (no unlocked match -> nothing); `photo.source === 'live'` becomes a
   * photoRequest for deliverPhoto, or nothing when no live photo path exists.
   */
  function turnMedia(save, heroineId, hs, parsed, { sceneTag, moodTag, ts, storyId, turnRecord }) {
    const beats = [];
    let photoRequest = null;
    if (!chatMediaOn()) return { beats, photoRequest };
    const lib = getMedia(heroineId);
    const seed = `${heroineId}|chat|${hs.stats.totalTurns}`;
    const fromLibrary = (req, kind) => {
      if (!lib?.size || !hintAllowed(req.hint)) return;
      const e = pickLibraryMedia(lib, { hint: req.hint, mood: moodTag, ctx: unlockContext(save, heroineId, stages), seed, currentScene: sceneTag, kind });
      if (!e) return;
      markSeen(save, heroineId, e.id);
      const view = chatMediaView(e, 'library');
      recordMedia(hs, turnRecord, view);
      beats.push(mediaBeat(view));
    };
    const p = parsed.photo;
    if (p?.source === 'library') fromLibrary(p, 'photo');
    else if (p?.source === 'live' && chatPhotos?.available && !chatPhotos.capped?.() && hintAllowed(p.hint)) photoRequest = { heroineId, storyId, hint: p.hint, sceneTag: sceneTag || '', mood: moodTag || null, ts };
    if (parsed.video?.source === 'library') fromLibrary(parsed.video, 'video');
    return { beats, photoRequest };
  }

  /**
   * Resolve a live photo request from sendTurn. Live: the gateway URL; mock: one of her library
   * photos (or her portrait). Any failure, 429 daily cap or null URL -> null, silently. On success
   * the photo is recorded on the turn it belongs to and returned as a media beat.
   */
  async function deliverPhoto(save, heroineId, req) {
    if (!req?.hint || !chatPhotos || !chatMediaOn()) return null;
    let heroine;
    let hs;
    try {
      ({ heroine, hs } = resolve(save, heroineId, req.storyId ? { storyId: req.storyId } : {}));
    } catch {
      return null;
    }
    const r = await chatPhotos.fetchLive({ heroineId, hint: req.hint, sceneTag: req.sceneTag || '' });
    if (!r) return null;
    let view;
    if (r.substitute) {
      const e = mockLivePhoto(getMedia(heroineId), { hint: req.hint, sceneTag: req.sceneTag, mood: req.mood, ctx: unlockContext(save, heroineId, stages), seed: `${heroineId}|live|${req.ts}`, placeholder: heroine.portrait || '' });
      if (!e) return null;
      if (e.id) markSeen(save, heroineId, e.id);
      view = chatMediaView(e, 'live');
    } else view = chatMediaView({ id: null, url: r.url, kind: 'photo', scene: req.sceneTag || '', mood: req.mood }, 'live');
    if (!view) return null;
    recordMedia(hs, [...hs.turns].reverse().find((t) => t.role === 'heroine' && t.ts === req.ts) || null, view);
    return mediaBeat(view);
  }

  /**
   * Voice cue: after a stage-up, the heroine's first reply is voice-worthy. A cue set earlier is
   * consumed by these beats (when they hold a heroine line); a stage crossed now sets a new cue for
   * the next reply (this turn's heart-event scene is already voiced).
   */
  function consumeVoiceCue(hs, heroine, beats, crossed = []) {
    let out = beats;
    if (hs.voiceCue) {
      const r = flagVoiceLines(beats, heroine, 'first');
      if (r.marked) {
        out = r.beats;
        delete hs.voiceCue;
      }
    }
    if (crossed.length) hs.voiceCue = true;
    return out;
  }

  /** Stage change of a turn/choice. `first` = a stage never reached before (celebrated); re-reaching one after a drop is `regained`. */
  function stageResult(before, hs, aff) {
    const idx = stageIndexFor(hs.affection, stages);
    const peak = Number.isInteger(hs.peakStage) ? hs.peakStage : before;
    const up = aff.crossed.length > 0;
    const first = up && idx > peak;
    hs.peakStage = Math.max(peak, idx);
    return { index: idx, name: stages[idx].name, up, first, regained: up && !first, down: idx < before, from: stages[before].name, behaviour: up || idx < before ? stages[idx].behaviour : undefined };
  }

  /** Unlock heart events for crossed stages; in story mode queue their blocking choices. */
  function triggerHeartEvents(hs, heroine, story, crossed, identity, save = null) {
    const out = [];
    for (const idx of crossed) {
      for (const ev of (heroine.heartEvents || []).filter((e) => e.stage === idx)) {
        const id = `${heroine.id}:${ev.id}`;
        if (!unlock(hs, id)) continue;
        const def = story ? heroine.heartChoices?.[ev.id] || ev.choice : null;
        if (!hs.events) hs.events = {};
        if (def) pushPending(hs, makePending({ source: 'heart', id: ev.id, def, blocking: true }));
        else hs.events[ev.id] = { done: true };
        const beats = flagVoiceLines(story ? filterBeats(fillBeats(ev.beats, identity), hs) : ev.beats, heroine, 'all').beats;
        out.push({ ...ev, beats, mediaEntry: save && ev.media ? mediaById(save, heroine.id, ev.media) : null, galleryId: id, stageName: stages[idx].name, behaviour: stages[idx].behaviour, choice: def ? { prompt: def.prompt, options: def.options.map((o) => ({ id: o.id, label: o.label })) } : null });
      }
    }
    return out;
  }

  /** Close the current written episode if its goal is met or it stalled; open the follow-up. */
  async function closeScripted(hs, heroine, story, identity, ask, hintSummary) {
    const ev = evaluateEpisode(story, hs, cfg.story);
    if (!ev) return null;
    const next = ev.nextId ? episodeById(story, ev.nextId) : null;
    const returnTo = ev.outcome === 'cold' && next?.kind === 'mend' ? ev.returnTo : null;
    hs.scriptLog[ev.ep.id] = { outcome: ev.outcome, rating: ev.rating, points: ev.points, episode: hs.episode.index };
    const gained = hs.episode.gained || 0;
    const rolled = await rollEpisode({ heroine, hs, cfg, ask, stageName: stageName(hs), hintSummary, now: now(), story, identity, nextSeed: next });
    if (next) Object.assign(hs.episode, scriptedEpisodeFields(next, returnTo ? { returnTo } : {}));
    if (hs.world) hs.world.nextDay = true;
    const closingBeats = ev.outcome === 'complete' ? ev.ep.completeBeats : ev.ep.coldBeats;
    return {
      reason: ev.outcome === 'complete' ? 'goal_complete' : 'stalled',
      ...rolled,
      opened: { ...hs.episode },
      result: { outcome: ev.outcome, rating: ev.rating, points: ev.points, gained, bonusFlags: ev.bonusFlags, scriptId: ev.ep.id, beats: filterBeats(fillBeats(closingBeats || [], identity), hs) },
      openingBeats: next ? filterBeats(fillBeats(next.opening || [], identity), hs) : [],
    };
  }

  /**
   * Resolve the current pending choice (heart event, tension scene, episode choice point, surprise).
   * No LLM call, no turn spent. Applies the option's flag, memory, affection and cold/warm effects.
   */
  async function choose(save, heroineId, optionId, opts = {}) {
    const { heroine, story } = resolve(save, heroineId, opts);
    const hs = ensure(save, heroineId, opts);
    const p = currentPending(hs);
    if (!p) return { ok: false, error: 'NO_CHOICE' };
    const opt = p.options.find((o) => o.id === optionId);
    if (!opt) return { ok: false, error: 'UNKNOWN_OPTION' };
    hs.pending.shift();
    const identity = identityOf(story, hs);
    hs.choices[`${p.source}:${p.id}`] = opt.id;
    setKeyFlag(hs, opt.flag);
    if (opt.memory) hs.bible.facts = pushCapped(hs.bible.facts, [truncate(opt.memory, 40)], cfg.story.bibleListMax);
    if (p.source === 'heart') hs.events[p.id] = { done: true, option: opt.id };
    const stageBefore = stageIndexFor(hs.affection, stages);
    const cap = p.source === 'social' ? cfg.social?.maxChoiceAffection ?? MAX_CHOICE_AFFECTION : MAX_CHOICE_AFFECTION;
    let d = clamp(Math.round(opt.affection || 0), -cap, cap);
    d = coldScale(d, hs, tcfg);
    if (d > 0) d = Math.min(d, Math.max(0, cfg.affection.dailyGainCap - hs.daily.gained));
    const aff = applyAffection(hs, d, cfg.affection);
    if (hs.episode.scriptId) hs.episode.gained = (hs.episode.gained || 0) + aff.delta;
    if (social && p.source === 'social') social.applyChoice(save, heroine, opt);
    let cold = { state: isCold(hs) ? 'active' : 'none' };
    if (opt.warm && isCold(hs)) {
      endCold(hs);
      cold = { state: 'ended', recovered: true };
    } else if (opt.cold && !isCold(hs)) {
      startCold(hs, 'choice', tcfg.coldTurns);
      cold = { state: 'started', turnsLeft: tcfg.coldTurns, reason: 'choice' };
    }
    const beats = consumeVoiceCue(hs, heroine, filterBeats(fillBeats(opt.beats, identity), hs), aff.crossed);
    const ts = now();
    hs.turns.push({ role: 'player', text: opt.label, ts, ep: hs.episode.index, choice: true });
    hs.turns.push({ role: 'heroine', text: beats.filter((b) => b.type === 'line').map((b) => b.text).join(' '), narration: beats.filter((b) => b.type === 'narration').map((b) => b.text).join(''), dialogue: beats.filter((b) => b.type === 'line').map((b) => ({ who: heroine.name, text: b.text })), sceneTag: hs.lastSceneTag, moodTag: hs.lastMoodTag, ts, ep: hs.episode.index });
    if (hs.turns.length > cfg.story.storedTurnsMax) hs.turns.splice(0, hs.turns.length - cfg.story.storedTurnsMax);
    const heartEvents = triggerHeartEvents(hs, heroine, story, aff.crossed, identity, save);
    let episode = null;
    if (story && hs.episode.scriptId) {
      const ev = evaluateEpisode(story, hs, cfg.story);
      if (ev?.outcome === 'complete') episode = await closeScripted(hs, heroine, story, identity, (msgs, meta) => llm.ask(msgs, { ...meta, heroine, hs, story, identity }), '');
    }
    const endings = story?.endings?.length ? checkEndings(save, story.id) : [];
    const stageRes = stageResult(stageBefore, hs, aff);
    if (social) social.snapshot(save, heroineId, hs, milestoneOf({ stage: stageRes, heartEvents, endings }));
    return { ok: true, source: p.source, id: p.id, option: { id: opt.id, label: opt.label, flag: opt.flag || null }, beats, affection: aff, stage: stageRes, heartEvents, cold, episode, endings, pending: publicChoice(currentPending(hs)) };
  }

  /** The pending choice the UI should show (or null). */
  function pendingChoice(save, heroineId, opts = {}) {
    const hs = ensure(save, heroineId, opts);
    return publicChoice(currentPending(hs));
  }

  return { mediaFor, mediaById, deliverPhoto, ensure, ensureStory, enter, sendTurn, choose, pendingChoice, setIdentity, setIntro, setPlayerNote, checkEndings, stageName, prologueBeats, identityOf, statusOf, playState, behaviourFor, turns: gate };
}
