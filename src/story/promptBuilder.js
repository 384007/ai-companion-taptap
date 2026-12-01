/**
 * Prompt builder: persona card + story bible + tiered memory + recent turns, under a token budget.
 *
 * Priority when the budget is tight:  system/persona  >  current input  >  bible (capped)  >
 * recent verbatim turns (newest first)  >  episode summaries (newest first).
 */
import { GUARDRAILS } from '../compliance/guardrails.js';
import { SCENES } from '../data/scenes.js';
import { estimateTokens, messagesTokens } from './tokens.js';
import { truncate } from '../core/util.js';

export const MOOD_TAGS = ['happy', 'shy', 'annoyed', 'thoughtful', 'sad', 'neutral'];

export function allowedScenes(heroine) {
  const own = heroine.scenes || [];
  return [...new Set([heroine.opening?.sceneTag, ...own].filter((t) => t && SCENES[t]))];
}

export function renderPersona(heroine, { address } = {}) {
  const v = heroine.voice || {};
  return [
    '【角色卡】',
    `姓名：${heroine.name}｜年龄：${heroine.age}｜职业：${heroine.job}${heroine.city ? `｜城市：${heroine.city}` : ''}`,
    `性格：${(heroine.personality || []).join('、')}`,
    `简介：${heroine.summary || ''}`,
    `背景：${heroine.background || ''}`,
    `说话方式：${v.style || ''}`,
    v.habits?.length ? `小习惯：${v.habits.join('；')}` : '',
    v.catchphrases?.length ? `口头禅：${v.catchphrases.join(' / ')}` : '',
    address ? `对玩家的称呼：${address}（见【玩家身份】）` : v.addressPlayer ? `对玩家的称呼：${v.addressPlayer}` : '',
    `喜欢：${(heroine.likes || []).join('、')}`,
    `讨厌：${(heroine.dislikes || []).join('、')}`,
    `人生目标：${heroine.goal || ''}`,
    `长线伏笔（不要主动全盘托出，随关系推进逐步揭示）：${heroine.secret || ''}`,
    `扮演要点：${heroine.personaCard || ''}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function directorRules({ heroine, stage, affection, lastScene, scenes, photos = false, social = false }) {
  const name = heroine.name;
  return [
    `你同时担任这部恋爱互动故事的“导演”和女主角${name}。玩家会输入对话，或用（括号）描述动作。`,
    `请结合记忆和本集目标自然地推进故事。每次回复：一段简短旁白（第三人称，写环境、动作、神态，不超过120字），以及1-3句${name}的台词。可以偶尔出现路人配角。`,
    '不要替玩家说话，不要决定玩家的行动或心理。保持角色口吻，不要出戏，不要提及AI或系统。',
    `当前好感阶段：${stage}（${affection}/100）。${name}的亲密程度必须与该阶段相符，不能跳跃。`,
    'affectionDelta：玩家这句话对她的打动程度，-3到5的整数（引擎会再校正）。',
    `sceneTag：从 [${scenes.join(', ')}] 中选择当前所在场景；场景未变化时沿用 "${lastScene}"。`,
    `moodTag：从 [${MOOD_TAGS.join(', ')}] 中选择她此刻的情绪。`,
    'episodeSummary：仅当本集目标已自然达成、适合收尾时，用一句话总结本集；否则为空字符串。',
    'flagsSet：本轮新出现、值得长期记住的事实（如"约好周末看电影"），没有则为空数组。',
    'suggestions：2-3条玩家接下来可能说的话或做的事，第一人称、每条不超过16字，动作用（括号）包住；风格各不相同（例如一条温柔、一条俏皮、一条推进剧情）。',
    photos
      ? `photo（可选）：只有玩家想看照片、或剧情里${name}自然想分享时才加，平时不要输出该字段。{"source":"library","hint":"…"} 发一张她已有的照片，hint 用英文场景关键词（如 "flower cafe"）；{"source":"live","hint":"…"} 现拍一张，hint 用不超过10个英文单词描述画面。只能是得体的日常照片；发照片时台词要自然地提到它。`
      : '',
    social ? 'mention（可选）：玩家本轮提到了其他女性时，填她的名字（字符串）；没有就不要输出该字段。' : '',
    social ? `jealousyDelta（可选）：本轮${name}醋意的变化，-10到10的整数（引擎会再校正）；玩家安抚、承诺为负，提起别的女人为正；没有变化就不要输出。` : '',
    '只输出一个JSON对象，不要输出任何其他文字或代码块标记。格式：',
    `{"narration":"…","dialogue":[{"who":"${name}","text":"…"}],"affectionDelta":1,"sceneTag":"${lastScene}","moodTag":"neutral","episodeSummary":"","flagsSet":[],"suggestions":["…","…"]}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Story mode context, rendered into the system prompt of EVERY turn (never trimmed by the budget):
 * the story's world plus the player's identity (nickname + role) from the setup screen.
 * @param {object} resolved  output of identity.resolveIdentity()
 */
export function renderStoryContext(story, resolved, heroine) {
  if (!story) return '';
  const name = heroine?.name || '她';
  const world = [`【故事】《${story.title}》`, `故事梗概：${truncate(story.synopsis, 220)}`];
  if (story.worldNotes?.length) world.push(`世界设定：${story.worldNotes.join('；')}`);
  const lines = [world.join('\n')];
  if (resolved) {
    lines.push(
      '【玩家身份 · 每轮都必须遵守】',
      `${name}称呼玩家为“${resolved.nickname}”。对白里需要称呼玩家时，就用这个称呼。`,
      resolved.custom
        ? `玩家自定的身份：“${resolved.roleName}”。这是玩家给自己的设定，${name}对玩家的了解与态度要与之相符；若与安全准则冲突，以安全准则为准。`
        : `玩家在这个世界里的身份：${resolved.roleName}——${resolved.roleDesc}`,
      '玩家的行动和心理仍由玩家自己决定，不要替玩家说话。',
    );
    if (resolved.note) {
      lines.push(
        `【玩家设定卡 · 玩家写下的关于自己的事实】\n“${truncate(String(resolved.note).replace(/\s*\n+\s*/g, ' / '), 520)}”\n${name}可以自然地知道或逐步了解这些信息，在合适时让它们影响对话；不要逐条复述，不要与之矛盾。`,
      );
    }
  }
  return lines.join('\n');
}

/**
 * Game state for this turn (engine-owned), rendered into the system prompt every turn:
 * the current stage's behaviour prompt, today's mood, an active cold period and the choices she
 * remembers (key flags from heart events / choice points; never trimmed by the token budget).
 */
export function renderPlayState(play, heroine) {
  if (!play) return '';
  const name = heroine?.name || '她';
  const lines = [];
  if (play.stage && play.behaviour) lines.push(`【关系阶段 · ${play.stage.name} · 行为准则】${play.behaviour}`);
  if (play.mood) lines.push(`【今日状态 · ${play.mood.name}】${play.mood.prompt}`);
  if (play.cold) {
    lines.push(
      `【冷淡期 · 还剩约${play.cold.turnsLeft}轮】${name}现在${play.cold.reason === 'hurt' ? '被玩家刚才的话伤到了' : '对玩家有些失望'}：回答简短、语气冷淡，不主动延伸话题，不撒娇也不调侃；只有真诚的道歉或体贴的行动才能让她慢慢缓和。affectionDelta 要更吝啬。${play.cold.tone || ''}`,
    );
  }
  if (play.keyFlags?.length) lines.push(`【${name}记得的选择 · 在合适时自然地提起或让它影响态度】${play.keyFlags.slice(-12).join('；')}`);
  return lines.join('\n');
}

function renderList(title, items) {
  return items?.length ? `${title}：${items.join('；')}` : '';
}

/** Render tier (c) — the story bible — trimming oldest list items until it fits `maxTokens`. */
export function renderBible(bible, maxTokens) {
  const b = structuredClone(bible || {});
  const lists = ['facts', 'promises', 'relationships', 'openHooks'];
  const render = () =>
    [
      '【故事圣经】',
      renderList('人物关系', b.relationships),
      renderList('已知事实', b.facts),
      renderList('承诺与约定', b.promises),
      renderList('未解伏笔', b.openHooks),
      Object.keys(b.flags || {}).length ? `标记：${Object.keys(b.flags).join('、')}` : '',
      b.chronicle ? `前情编年：${b.chronicle}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  let text = render();
  let guard = 200;
  while (estimateTokens(text) > maxTokens && guard--) {
    const longest = lists.filter((k) => b[k]?.length).sort((x, y) => b[y].length - b[x].length)[0];
    if (longest) b[longest].shift();
    else if (b.chronicle) b.chronicle = b.chronicle.slice(Math.floor(b.chronicle.length / 3));
    else break;
    text = render();
  }
  return text;
}

export function turnToMessage(t) {
  if (t.role === 'player') return { role: 'user', content: t.text };
  return {
    role: 'assistant',
    content: JSON.stringify({ narration: t.narration || '', dialogue: t.dialogue || [{ who: '', text: t.text }] }),
  };
}

/**
 * @param {object} [p.story]     story module (story mode only)
 * @param {object} [p.identity]  resolved identity (identity.resolveIdentity) — injected every turn
 * @param {string|null} [p.social] the social slice (story/social.js renderSocialSlice); '' = nothing to
 *                                 inject this turn, null = the social system is not wired (no fields)
 */
export function buildTurnMessages({ heroine, hs, input, cfg, stageName, story = null, identity = null, status = '', play = null, social = null }) {
  const scfg = cfg.story;
  const budget = scfg.tokenBudget;
  const scenes = allowedScenes(heroine);
  const storyText = renderStoryContext(story, identity, heroine);
  const system = {
    role: 'system',
    content: [GUARDRAILS, directorRules({ heroine, stage: stageName, affection: hs.affection, lastScene: hs.lastSceneTag || scenes[0], scenes, photos: cfg.chatMedia?.enabled === true, social: cfg.social?.enabled === true && social !== null }), renderPlayState(play, heroine), social || '', renderPersona(heroine, { address: identity?.nickname }), storyText]
      .filter(Boolean)
      .join('\n\n'),
  };
  const finalUser = { role: 'user', content: input };
  let used = messagesTokens([system, finalUser]);

  const ep = hs.episode;
  const episodeText = `【本集】第${ep.index}话「${ep.title}」｜本集目标：${ep.goal || '自然推进关系'}｜悬念：${ep.hook || '无'}｜已进行${ep.turnCount}轮（约${scfg.episodeLength}轮一集）${status ? `\n【此刻】${status}` : ''}`;
  let bibleText = renderBible(hs.bible, Math.max(80, Math.floor(budget * 0.22)));
  used += estimateTokens(episodeText) + estimateTokens(bibleText) + 8;

  // tier (a): recent verbatim turns, newest first
  const recent = hs.turns.slice(-scfg.recentTurnsVerbatim);
  const turnMsgs = [];
  for (let i = recent.length - 1; i >= 0; i--) {
    const m = turnToMessage(recent[i]);
    const t = estimateTokens(m.content) + 4;
    if (used + t > budget) break;
    used += t;
    turnMsgs.unshift(m);
  }

  // tier (b): episode summaries, newest first
  const sums = hs.episodes.slice(-scfg.summariesInContextMax);
  const sumLines = [];
  for (let i = sums.length - 1; i >= 0; i--) {
    const line = `第${sums[i].index}话「${sums[i].title}」：${sums[i].summary}`;
    const t = estimateTokens(line) + 1;
    if (used + t > budget) break;
    used += t;
    sumLines.unshift(line);
  }

  const memoryMsg = () => ({
    role: 'system',
    content: [bibleText, sumLines.length ? `【往期剧集】\n${sumLines.join('\n')}` : '', episodeText].filter(Boolean).join('\n\n'),
  });
  let messages = [system, memoryMsg(), ...turnMsgs, finalUser];
  // Exact enforcement: the estimates above ignore separators; trim oldest summaries, then oldest turns.
  // Last resort: shrink the bible. Only the system prompt + current input are never trimmed.
  let bibleCap = Math.max(80, Math.floor(budget * 0.22));
  while (messagesTokens(messages) > budget && (sumLines.length || turnMsgs.length || bibleCap > 40)) {
    if (sumLines.length) sumLines.shift();
    else if (turnMsgs.length) turnMsgs.shift();
    else {
      bibleCap = Math.floor(bibleCap * 0.6);
      bibleText = bibleCap > 40 ? renderBible(hs.bible, bibleCap) : '';
    }
    messages = [system, memoryMsg(), ...turnMsgs, finalUser];
  }
  return {
    messages,
    tokens: messagesTokens(messages),
    included: { turns: turnMsgs.length, summaries: sumLines.length },
  };
}

export function buildSummaryMessages({ heroine, hs, episodeTurns }) {
  const ep = hs.episode;
  const log = episodeTurns
    .map((t) => (t.role === 'player' ? `玩家：${t.text}` : `${heroine.name}：${t.narration ? `（${t.narration}）` : ''}${(t.dialogue || []).map((d) => d.text).join(' ')}`))
    .join('\n');
  return [
    {
      role: 'system',
      content: [
        GUARDRAILS,
        `你是长篇恋爱故事的编辑，负责为女主角${heroine.name}的故事做本集总结并更新故事圣经。`,
        '只输出一个JSON对象：{"episodeSummary":"不超过120字的本集总结","title":"本集标题(可选)","bibleUpdates":{"relationships":[],"facts":[],"promises":[],"openHooks":[],"resolvedHooks":[]}}',
        '每个列表最多3条，每条不超过30字；只记录对后续剧情有用的信息。',
      ].join('\n'),
    },
    { role: 'user', content: `第${ep.index}话「${ep.title}」 目标：${ep.goal}\n悬念：${ep.hook}\n\n本集记录：\n${log}` },
  ];
}

export function buildSeedMessages({ heroine, hs, stageName, story = null, identity = null }) {
  const last = hs.episodes.slice(-3).map((e) => `第${e.index}话「${e.title}」：${e.summary}`).join('\n');
  return [
    {
      role: 'system',
      content: [
        GUARDRAILS,
        `你是长篇恋爱故事的编剧，为女主角${heroine.name}策划下一集。故事永不完结，每集要有新的小目标和一个吊胃口的悬念。`,
        '只输出一个JSON对象：{"title":"不超过8字的集标题","goal":"本集玩家可以追求的小目标","hook":"一个引向后续的悬念"}',
        renderPersona(heroine, { address: identity?.nickname }),
        renderStoryContext(story, identity, heroine),
      ]
        .filter(Boolean)
        .join('\n\n'),
    },
    {
      role: 'user',
      content: `当前关系阶段：${stageName}（${hs.affection}/100）\n${renderBible(hs.bible, 600)}\n\n最近剧集：\n${last || '（无）'}\n\n请策划第${hs.episode.index + 1}话。`,
    },
  ];
}
