/**
 * 恋爱练习生 — central configuration.
 *
 * This is the ONLY module that may contain endpoints, model lists, economy numbers,
 * filter lists and feature flags. Every other module receives values from here.
 *
 * Override order (later wins):
 *   1. DEFAULTS below
 *   2. Vite env vars at build time (VITE_LLM_BASE_URL, VITE_LLM_API_KEY, VITE_LLM_MODELS, VITE_LLM_MODE)
 *   3. globalThis.__LALXS_CONFIG__ (deep-merged), e.g. injected by a <script> in game/index.html
 *      at TapTap packaging time, so the backend can be changed without a rebuild.
 */

const DEFAULTS = {
  app: {
    title: '恋爱练习生',
    subtitle: 'LOVE TRAINEE',
    version: '1.0.0',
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
  },

  affection: {
    max: 100,
    /** 5 stages. `min` is the threshold; crossing upward triggers that stage's heart event. */
    stages: [
      { id: 'stranger', name: '初识', min: 0 },
      { id: 'familiar', name: '熟悉', min: 20 },
      { id: 'heartbeat', name: '心动', min: 40 },
      { id: 'ambiguous', name: '暧昧', min: 60 },
      { id: 'lover', name: '恋人', min: 80 },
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
  },

  compliance: {
    aiLabel: 'AI生成',
    aiDisclaimer: '本作角色及对话内容均由人工智能生成，所有角色均为虚构的成年人，与现实人物无关。',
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
  const o = { llm: {} };
  if (env.VITE_LLM_BASE_URL) o.llm.baseUrl = env.VITE_LLM_BASE_URL;
  if (env.VITE_LLM_API_KEY) o.llm.apiKey = env.VITE_LLM_API_KEY;
  if (env.VITE_LLM_MODE) o.llm.mode = env.VITE_LLM_MODE;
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

export const CONFIG = buildConfig(globalThis.__LALXS_CONFIG__);
export { DEFAULTS };
