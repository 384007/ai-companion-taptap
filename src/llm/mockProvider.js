/**
 * MOCK provider — a scripted, persona-aware responder implementing the same interface as the
 * OpenAI provider. It reads `meta` (heroine, heroine save, player input, request kind) instead of
 * the prompt, and returns JSON text so the real parser path is exercised. Deterministic for a given
 * (heroine, input, turn number), which keeps tests reproducible.
 */
import { hashStr, seededRandom, pick, truncate } from '../core/util.js';
import { sceneFromText } from '../data/scenes.js';
import { allowedScenes } from '../story/promptBuilder.js';
import { wantsPhoto } from '../story/chatMedia.js';

const COMPLIMENT = ['漂亮', '好看', '可爱', '厉害', '喜欢你', '美', '温柔', '优秀', '棒'];
const ACTION_HINT = /^[（(*].*[)）*]?$|递|握|牵|拉|抱|靠近|看着|摸|拍/;
const QUESTION = /[?？]$|吗$|呢$|什么|为什么|怎么|哪/;

function detect(input, heroine) {
  const t = String(input || '');
  const like = (heroine.affectionHints?.likes || []).find((k) => t.includes(k));
  const dislike = (heroine.affectionHints?.dislikes || []).find((k) => t.includes(k));
  const compliment = COMPLIMENT.find((k) => t.includes(k));
  if (dislike) return { mood: 'annoyed', delta: -2, kw: dislike };
  if (like) return { mood: 'happy', delta: 3, kw: like };
  if (compliment) return { mood: 'shy', delta: 2, kw: compliment };
  if (QUESTION.test(t)) return { mood: 'thoughtful', delta: 1 };
  if (ACTION_HINT.test(t)) return { mood: 'shy', delta: 1, action: true };
  return { mood: 'neutral', delta: 1 };
}

const NARRATION = {
  happy: ['眼睛弯了起来，笑意从嘴角一直漫到眼底。', '像是被说中了心事，整个人都明亮了几分。'],
  shy: ['微微别开了视线，耳尖悄悄泛起一点红。', '低头抿了抿唇，像是在掩饰什么。'],
  annoyed: ['笑容淡了一点，语气仍旧礼貌，却多了几分距离。', '轻轻皱了下眉，没有立刻回答。'],
  thoughtful: ['安静了几秒，认真地想着你的问题。', '目光落在远处，像在斟酌每一个字。'],
  neutral: ['安静地听你说完，点了点头。', '侧过身，给你让出一点位置。'],
};

/** First-person reply ideas per mood. {like} / {scene} are filled from persona + scene data. */
const SUGGEST = {
  happy: ['（笑着看她）你开心的样子真好', '还想听你多说一点', '下次我们一起去？'],
  shy: ['我说的是真心话', '（假装没看见她脸红）', '你害羞的样子也很好看'],
  annoyed: ['抱歉，是我说错话了', '（安静地陪在她身边）', '我们换个话题吧'],
  thoughtful: ['不急，你慢慢想', '那你自己怎么看？', '（给她倒了一杯温水）'],
  neutral: ['你平时都喜欢做什么？', '（往她身边靠近一点）', '今天过得怎么样？'],
  sad: ['（轻轻拍了拍她的肩）', '想说的话我都在听', '要不要出去走走？'],
};

/** 2-3 plausible next lines for the player: one persona-aware, the rest by mood. Deterministic. */
export function mockSuggestions({ heroine, mood, input, rnd, identity }) {
  const pool = [...(SUGGEST[mood] || SUGGEST.neutral)];
  const likes = heroine.likes || [];
  if (likes.length) pool.unshift(`聊聊${pick(likes, rnd)}吧`);
  if (identity?.roleName && !identity.custom) pool.push(`作为${truncate(identity.roleName, 6)}，我想帮你`);
  const out = [];
  for (const t of pool) {
    const line = truncate(t, 16);
    if (line !== input && !out.includes(line)) out.push(line);
  }
  // rotate deterministically so consecutive turns don't always show the same first chip
  const k = Math.floor(rnd() * out.length);
  const rotated = [...out.slice(k), ...out.slice(0, k)];
  return rotated.slice(0, rnd() < 0.5 ? 2 : 3);
}

function turnReply(meta) {
  const { heroine, hs, input, identity, cold } = meta;
  const rnd = seededRandom(hashStr(`${heroine.id}|${input}|${hs.stats.totalTurns}`));
  let d = detect(input, heroine);
  // a cold period (engine state) makes her brief and hard to please
  if (cold) d = { mood: 'annoyed', delta: Math.min(d.delta, 0), kw: undefined };
  const lines = (cold && heroine.coldLines?.length ? heroine.coldLines : null) || heroine.mockLines?.[d.mood] || heroine.mockLines?.neutral || ['嗯。'];
  const mannerism = pick(heroine.mannerisms || ['看着你'], rnd);
  const narration = `${heroine.name}${mannerism}，${pick(NARRATION[d.mood], rnd)}`;
  const first = pick(lines, rnd);
  // story mode: she uses the nickname the player chose (identity is injected into every turn)
  const dialogue = [{ who: heroine.name, text: identity?.nickname && identity.nickname !== '你' && rnd() < 0.6 ? `${identity.nickname}，${first}` : first }];
  if (d.kw && d.mood === 'happy') dialogue.push({ who: heroine.name, text: `说起“${d.kw}”……你怎么知道我喜欢这个？` });
  else if (d.action) dialogue.push({ who: heroine.name, text: '……你这样，我会不知道该怎么办的。' });
  else if (rnd() < 0.35 && heroine.voice?.catchphrases?.length) dialogue.push({ who: heroine.name, text: pick(heroine.voice.catchphrases, rnd) });

  const allowed = allowedScenes(heroine);
  const sceneTag = sceneFromText(input, allowed) || hs.lastSceneTag || allowed[0];
  const flagsSet = d.kw && d.mood === 'happy' ? [`聊过${d.kw}`] : [];
  const body = { narration, dialogue, affectionDelta: d.delta, sceneTag, moodTag: d.mood, episodeSummary: '', flagsSet };
  // about 1 in 8 replies omits suggestions, like a real model sometimes does — exercises the fallback
  if (rnd() >= 0.125) body.suggestions = mockSuggestions({ heroine, mood: d.mood, input, rnd, identity });
  // the player asked for a photo (typed, or the「让她发张照片」chip): answer with a live photo request
  // (no extra rnd draws, so every other reply stays exactly as before)
  if (wantsPhoto(input) && !cold) {
    body.photo = { source: 'live', hint: `selfie at the ${String(sceneTag).replace(/_/g, ' ')}` };
    body.dialogue = [...dialogue, { who: heroine.name, text: '给你，刚拍的。' }];
  }
  // social circle (supplement 6): report another heroine named in the input, probe when the engine
  // asks for it (no rnd draws, so replies without social meta stay exactly as before)
  const social = meta.social;
  if (social) {
    const named = (social.names || []).find((n) => n.name && String(input).includes(n.name));
    if (named) {
      body.mention = named.name;
      body.jealousyDelta = 3;
    }
    if (social.probe && !cold) body.dialogue = [...body.dialogue, { who: heroine.name, text: `……对了，${social.probe}？我就随口一问。` }];
    else if (social.tier >= 2 && !cold) body.dialogue = [...body.dialogue, { who: heroine.name, text: '……你最近好像挺忙的嘛。' }];
  }
  const json = JSON.stringify(body);
  // occasionally wrap in a code fence, like real models do — exercises the defensive parser
  return rnd() < 0.2 ? '```json\n' + json + '\n```' : json;
}

function summaryReply(meta) {
  const { heroine, hs, turns = [] } = meta;
  const said = turns.filter((t) => t.role === 'player').map((t) => truncate(t.text, 14)).slice(-2);
  const ep = hs.episode;
  return JSON.stringify({
    episodeSummary: `第${ep.index}话「${ep.title}」：你与${heroine.name}${ep.goal ? `为了“${truncate(ep.goal, 20)}”` : ''}共度了一段时光${said.length ? `，你提到了${said.join('、')}` : ''}。`,
    bibleUpdates: {
      relationships: [`你与${heroine.name}：好感${hs.affection}`],
      facts: said.length ? [`你曾说过“${said[said.length - 1]}”`] : [],
      promises: [],
      openHooks: ep.hook ? [ep.hook] : [],
      resolvedHooks: [],
    },
  });
}

function seedReply(meta) {
  const { heroine, hs } = meta;
  const seeds = heroine.episodeSeeds || [];
  const next = hs.episode.index + 1;
  const s = seeds.length ? seeds[(next - 2 + seeds.length) % seeds.length] : { title: '新的一天', goal: '共度时光', hook: '' };
  const lap = seeds.length ? Math.floor((next - 2) / seeds.length) : 0;
  return JSON.stringify({ title: lap ? `${s.title}·续${lap}` : s.title, goal: s.goal, hook: s.hook });
}

export function createMockProvider({ latencyMs = 0, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  return {
    name: 'mock',
    async chat({ meta }) {
      if (latencyMs) await sleep(latencyMs);
      if (!meta?.heroine) return JSON.stringify({ narration: '（模拟模式）', dialogue: [], affectionDelta: 0 });
      if (meta.kind === 'summary') return summaryReply(meta);
      if (meta.kind === 'seed') return seedReply(meta);
      return turnReply(meta);
    },
  };
}
