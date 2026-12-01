/**
 * 恋爱练习生 — central configuration.
 *
 * This is the ONLY module that may contain endpoints, model lists, economy numbers,
 * filter lists and feature flags. Every other module receives values from here.
 *
 * Override order (later wins):
 *   1. DEFAULTS below
 *   2. Vite env vars at build time (VITE_LLM_BASE_URL, VITE_LLM_API_KEY, VITE_LLM_MODELS, VITE_LLM_MODE,
 *      VITE_BACKEND_BASE_URL, VITE_BACKEND_MODE)
 *   3. globalThis.__LALXS_CONFIG__ (deep-merged), e.g. injected by a <script> in game/index.html
 *      at TapTap packaging time, so the backend can be changed without a rebuild.
 */

const DEFAULTS = {
  app: {
    title: '恋爱练习生',
    subtitle: 'LOVE TRAINEE',
    version: '2.0.0',
    saveKey: 'lalxs.save',
    designWidth: 390,
    designHeight: 844,
  },

  llm: {
    /** 'auto' = live when baseUrl + at least one model is configured, otherwise mock. */
    mode: 'auto', // 'auto' | 'live' | 'mock'
    baseUrl: '', // e.g. 'https://your-proxy.example.com'  -> POST {baseUrl}/v1/chat/completions
    apiKey: '', // Prefer a server-side proxy; a key shipped in an H5 bundle is visible to players.
    /** Ordered by preference. The router falls back down this list. */
    models: [
      // { id: 'primary-model', timeoutMs: 20000, maxTokens: 900, temperature: 0.9, jsonMode: true },
      // { id: 'fallback-model', timeoutMs: 15000, maxTokens: 900, temperature: 0.8, jsonMode: false },
    ],
    defaultTimeoutMs: 20000,
    retriesPerModel: 1, // extra attempts on the same model before falling back
    retryDelayMs: 400,
    cooldownMs: 60000, // a model that exhausted its retries is skipped for this long
    mockLatencyMs: 650, // simulated thinking time in mock mode (UI only; tests use 0)
  },

  /**
   * Online backend (V2): player identity, cloud saves, remote heroine/story registry.
   * The gateway is the same host as the LLM proxy unless `baseUrl` is set explicitly, and the
   * gateway token is `llm.apiKey` unless `token` is set. See README "API contract".
   *   GET  {baseUrl}/v1/heroines            -> { version, heroines: [...], stories?: [...] }
   *   GET  {baseUrl}/v1/saves/{playerId}    -> save JSON | 404
   *   PUT  {baseUrl}/v1/saves/{playerId}    <- full versioned save
   *   POST {baseUrl}/v1/wallet/{playerId}/ad-reward  (optional; 404 is tolerated)
   *   POST {llm.baseUrl}/v1/tts             <- { heroineId, text } -> audio/mpeg (voice messages)
   *   POST {baseUrl}/v1/chat-photo          <- { heroineId, hint, sceneTag } -> { url, remaining } (live photos)
   * Every request carries the header X-Player-Id.
   */
  backend: {
    /** 'auto' = live when a base URL is available (backend.baseUrl or llm.baseUrl), otherwise mock. */
    mode: 'auto', // 'auto' | 'live' | 'mock'
    baseUrl: '', // empty -> falls back to llm.baseUrl
    token: '', // empty -> falls back to llm.apiKey (sent as Authorization: Bearer)
    timeoutMs: 6000, // per request; boot waits at most this long before going offline
    saveDebounceMs: 1500, // cloud upload debounce after a meaningful mutation
    mockLatencyMs: 120, // simulated latency of the mock backend (UI only; tests use 0)
    playerIdKey: 'lalxs.playerId',
    registryCacheKey: 'lalxs.registry',
    mockServerKey: 'lalxs.mockServer', // where the mock backend keeps its "cloud" in the browser
    /** Turn economy authority: 'auto' = server-checked when both backend and LLM are live. */
    turnsAuthority: 'auto', // 'auto' | 'local' | 'server'
  },

  story: {
    recentTurnsVerbatim: 12, // tier (a)
    storedTurnsMax: 40, // verbatim turns kept in the save (older ones live on as summaries)
    episodeLength: 14, // player turns per episode before the engine closes it
    episodeMinLength: 6, // LLM may close an arc early (episodeSummary) but not before this
    summariesInContextMax: 8, // tier (b) — most recent N episode summaries considered
    summariesStoredMax: 40, // older summaries are folded into the bible chronicle
    chronicleMaxChars: 1200,
    bibleListMax: 24, // per list in tier (c): facts, promises, relationships, openHooks
    tokenBudget: 6000, // estimated prompt tokens for a turn request
    responseMaxChars: 900,
    minutesPerTurn: 6, // in-world clock advance per story turn (status header)
    scriptedEpisodeMinTurns: 3, // a written episode goal cannot complete before this many turns
    endingCheckEvery: 3, // story endings are checked every N turns (and on stage changes / episode ends)
  },

  affection: {
    max: 100,
    /** 5 stages. `min` is the threshold; crossing upward triggers that stage's heart event. */
    stages: [
      { id: 'stranger', name: '初识', min: 0, desc: '刚刚认识。她礼貌、客气，保持着社交距离。',
        behaviour: '她礼貌、得体，但保持社交距离：不主动谈私事，不接受肢体接触，称呼客气；被冒犯会明确拒绝或转移话题。可以对你好奇，但不会轻易相信你。' },
      { id: 'familiar', name: '熟悉', min: 20, desc: '她记住了你。会主动聊起自己的日常，偶尔开个玩笑。',
        behaviour: '她记得你说过的话，会主动分享日常、开些小玩笑、偶尔抱怨工作；仍然不谈秘密，对暧昧的话会装作没听懂或轻轻挡回去。' },
      { id: 'heartbeat', name: '心动', min: 40, desc: '她开始在意你的情绪，也会露出不轻易示人的一面。',
        behaviour: '她开始在意你：会因为你一句话开心或失落，会找借口多待一会儿，偶尔露出不轻易示人的一面；你靠近时会脸红但不躲开，仍不会先表白。' },
      { id: 'ambiguous', name: '暧昧', min: 60, desc: '彼此心照不宣。一句话、一个眼神都带着试探。',
        behaviour: '彼此心照不宣：她会试探你的心意，会吃醋、会撒娇、会主动约你；可以牵手、拥抱；愿意碰触秘密的边缘，但要你先给出真心。' },
      { id: 'lover', name: '恋人', min: 80, desc: '你们确认了心意。她愿意把秘密和未来都交给你。',
        behaviour: '她是你的恋人：坦率地表达喜欢与想念，会依赖你也会照顾你，愿意分享秘密与未来的打算；亲密表达仍含蓄优雅。被冷落时她会难过，并且直说。' },
    ],
    llmDeltaMin: -3,
    llmDeltaMax: 5,
    llmWeight: 0.6, // engine blends LLM suggestion with its own hint scoring
    likeBonus: 2,
    dislikePenalty: -2,
    perTurnMin: -4,
    perTurnMax: 6,
    dailyGainCap: 30,
    dailyFirstChatBonus: 2,
    minMeaningfulInputChars: 2,
  },

  economy: {
    dailyFreeTurns: 30,
    costPerMessage: 1,
    firstEverBonusTurns: 20,
    adRewardTurns: 10,
    adDailyCap: 5,
    stubAdDurationMs: 1500, // stub rewarded-ad "playback" time
    dailyGreetingTurns: 2, // bonus turns from each heroine's first-open greeting of the day (local wallet)
    checkinRewards: [5, 5, 6, 6, 8, 8, 12], // daily check-in by streak day (cycles every 7 days)
  },

  /**
   * Heroine voice messages（语音条）. Live: POST {llm.baseUrl}/v1/tts through the backend adapter
   * (voice assignment is server-side). Mock: the device's speechSynthesis; hidden when unavailable.
   */
  voice: {
    enabled: true,
    maxChars: 300, // server-side cap on spoken text
    charsPerSecond: 4.5, // duration estimate before the audio metadata has loaded
    timeoutMs: 15000, // per synthesis request
    lang: 'zh-CN', // speechSynthesis voice language (mock mode)
    speechRate: 1.05,
  },

  /**
   * In-chat photo / video messages (supplement 5). The chat reply may carry
   *   "photo": { "source": "library" | "live", "hint": "<short English phrase>" }
   * library: a photo from her media library (scene tag from the hint + mood + unlock rules);
   * live:    POST {gateway}/v1/chat-photo { heroineId, hint, sceneTag } -> { url, remaining }
   *          (429 { error: 'daily_cap' } = no more live photos today). Every failure: no photo.
   * Mock backend: a live request is answered with one of her library photos (or her portrait).
   */
  chatMedia: {
    enabled: true,
    photoChip: '让她发张照片', // suggestion chip; sent as an ordinary player turn
    chipMinTurns: 3, // first turn (per thread) the chip may appear on
    chipEvery: 5, // ...then every N turns, and not within N turns of her last photo
    chipContext: true, // also offer it when the conversation references photos / places / objects
    chipContextGap: 3, // ...at least N turns after her last photo and after the chip was last offered
    chipContextWords: ['照片', '拍照', '拍了', '自拍', '风景', '景色', '窗外', '天空', '晚霞', '星空', '穿搭', '裙子', '新衣服', '花束', '蛋糕', '礼物', '小猫', '猫咪', '狗狗', '作品', '样子', '打扮'],
    hintMaxChars: 80,
    liveTimeoutMs: 30000, // image generation is slow; the request gives up after this
    inlineWaitMs: 8000, // after her reply is shown, wait up to this long so the promised photo lands in the same turn (slower ones arrive later as a chat message)
  },

  /** Consequence and tension (story mode). The engine, not the LLM, owns these rules. */
  tension: {
    coldTriggerDelta: -3, // a single turn at or below this delta starts a cold period
    coldAfterNegatives: 2, // ...or this many negative turns in a row
    coldTurns: 4, // length of a cold period
    coldGainFactor: 0.5, // positive affection gains are scaled by this while she is cold
    apologyKeywords: ['对不起', '抱歉', '是我不好', '我错了', '别生气', '原谅我'],
    tensionCooldownTurns: 8, // turns between jealousy / misunderstanding scenes
  },

  /**
   * Multi-heroine romance (supplement 6): shared social circle, jealousy, encounters.
   * The graph is data (data/social.js + optional heroine.social); these are the engine's rules.
   * "Game day" = the local calendar day (the same day key as daily rituals).
   */
  social: {
    enabled: true,
    minStageToCare: 1, // she feels jealousy only from 熟悉 on (below that she just takes note)
    perception: { min: 15, max: 30 }, // a rival's milestone reaching her, scaled by closeness × weight
    soothe: { soothe: 10, exclusive: 18, commitment: 25 }, // jealousy removed by each kind
    sootheKeywords: {
      soothe: ['别吃醋', '别生气了', '你最重要', '只想见你', '没有别人', '只是朋友', '只是普通朋友'],
      exclusive: ['只约你', '就我们两个', '单独约会', '只和你去'],
      commitment: ['我只喜欢你', '只喜欢你一个', '我们在一起吧', '我认真的', '我保证'],
    },
    llmDeltaMax: 10, // the reply's jealousyDelta is clamped to ±this
    decayPerDay: 8, // natural decay per game day
    tiers: { probe: 30, scene: 60, confront: 85 },
    mentionCloseness: 0.5, // perception strength when she only knows the other woman from a mention
    milestoneWeights: { stage: [0, 0.25, 0.5, 0.75, 1], ending: 1 }, // by stage index reached; endings weigh 1
    badChoiceAffection: [-5, -10], // a jealousy scene handled badly (scaled by how jealous she is)
    maxChoiceAffection: 10, // social choice options may move affection by up to ±this
    encounter: { minStage: 2, minJealousy: 60, chance: 0.3, cooldownDays: 3 },
  },

  /** Surprise events from each heroine's written pool (story mode). */
  surprise: {
    chance: 0.15, // per eligible turn
    cooldownTurns: 6,
  },

  compliance: {
    /**
     * AI labelling (owner decision): small UI-level labels only — one "AI 生成内容" line in a corner
     * of the story/chat interface, the first-open notice (splash) and the store-page declaration.
     * No visible mark on images; implicit metadata labels stay in the served files (the client never
     * re-encodes images) and there is no in-game image download / export.
     * Voice messages are AI-generated too: the declaration and disclaimer name 语音 alongside
     * 对话、剧情与图像; the voice UI itself carries no extra mark.
     */
    aiLabel: 'AI 生成内容',
    storeDeclaration: '本游戏包含由人工智能生成的内容（角色对话、剧情、图像与语音）。所有角色均为虚构的成年人，与现实人物无关。',
    aiDisclaimer: '本作角色的对话、剧情、图像与语音均由人工智能生成，所有角色均为虚构的成年人，与现实人物无关。',
    restReminderMinutes: [60, 120],
    /** Replace with the platform-supplied lists at packaging time. Matching is case-insensitive substring. */
    inputBlocklist: ['裸照', '色情', '约炮', '性交', '未成年', '小学生', '初中生', '毒品', '自杀方法', '炸弹制作'],
    outputBlocklist: ['裸照', '色情', '性交', '毒品', '自杀方法'],
    maskChar: '＊',
    healthNotice: [
      '抵制不良游戏，拒绝盗版游戏。',
      '注意自我保护，谨防受骗上当。',
      '适度游戏益脑，沉迷游戏伤身。',
      '合理安排时间，享受健康生活。',
    ],
  },

  ui: {
    textSpeeds: { slow: 70, normal: 38, fast: 16, instant: 0 }, // ms per character
    defaultTextSpeed: 'normal',
    splashMinMs: 1200,
  },

  features: {
    particles: true,
    ambientMotion: true, // breathing + parallax portraits
    dailyGreeting: true,
    backlog: true,
    showModelBadge: true,
  },
};

function isObj(v) {
  return v && typeof v === 'object' && !Array.isArray(v);
}

export function deepMerge(base, over) {
  if (!isObj(over)) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = isObj(v) && isObj(base[k]) ? deepMerge(base[k], v) : v;
  }
  return out;
}

function envOverrides() {
  let env = {};
  try {
    env = import.meta.env || {};
  } catch {
    env = {};
  }
  const o = { llm: {}, backend: {} };
  if (env.VITE_LLM_BASE_URL) o.llm.baseUrl = env.VITE_LLM_BASE_URL;
  if (env.VITE_LLM_API_KEY) o.llm.apiKey = env.VITE_LLM_API_KEY;
  if (env.VITE_LLM_MODE) o.llm.mode = env.VITE_LLM_MODE;
  if (env.VITE_BACKEND_BASE_URL) o.backend.baseUrl = env.VITE_BACKEND_BASE_URL;
  if (env.VITE_BACKEND_MODE) o.backend.mode = env.VITE_BACKEND_MODE;
  if (env.VITE_LLM_MODELS) {
    o.llm.models = String(env.VITE_LLM_MODELS)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((id) => ({ id }));
  }
  return o;
}

export function buildConfig(runtimeOverride) {
  let cfg = deepMerge(DEFAULTS, envOverrides());
  cfg = deepMerge(cfg, runtimeOverride);
  cfg.llm.models = (cfg.llm.models || []).map((m) => ({
    timeoutMs: cfg.llm.defaultTimeoutMs,
    maxTokens: 900,
    temperature: 0.9,
    jsonMode: false,
    ...(typeof m === 'string' ? { id: m } : m),
  }));
  return cfg;
}

/** Resolved LLM mode for a config. */
export function resolveLlmMode(cfg) {
  if (cfg.llm.mode === 'mock') return 'mock';
  const ready = Boolean(cfg.llm.baseUrl) && cfg.llm.models.length > 0;
  if (cfg.llm.mode === 'live') return ready ? 'live' : 'mock';
  return ready ? 'live' : 'mock';
}

/** Effective backend base URL (backend.baseUrl, else the LLM gateway). */
export function backendBaseUrl(cfg) {
  return String(cfg.backend?.baseUrl || cfg.llm.baseUrl || '').trim();
}

/** Resolved backend mode: 'live' talks to the gateway, 'mock' uses the in-process mock backend. */
export function resolveBackendMode(cfg) {
  const mode = cfg.backend?.mode || 'auto';
  if (mode === 'mock') return 'mock';
  return backendBaseUrl(cfg) ? 'live' : 'mock';
}

/** Who decides whether a chat turn may be spent: the local wallet or the server. */
export function resolveTurnsAuthority(cfg) {
  const a = cfg.backend?.turnsAuthority || 'auto';
  if (a === 'local' || a === 'server') return a;
  return resolveBackendMode(cfg) === 'live' && resolveLlmMode(cfg) === 'live' ? 'server' : 'local';
}

export const CONFIG = buildConfig(globalThis.__LALXS_CONFIG__);
export { DEFAULTS };
