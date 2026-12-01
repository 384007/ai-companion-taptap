/**
 * Bootstrap: wires config -> core -> net -> llm -> story -> economy -> compliance -> UI.
 * This is the only module that knows about every layer.
 *
 * Boot order (V2, online):
 *   1. player identity (anonymous UUID, local) -> backend adapter (live gateway or mock)
 *   2. content registry: bundled heroines/stories + the cached remote registry
 *   3. local save (migrated) -> engine
 *   4. in the background while the splash shows: fetch the remote registry and the cloud save,
 *      keep the newer save by updatedAt. The splash waits for this (bounded by backend.timeoutMs).
 */
import { CONFIG, resolveTurnsAuthority } from './config.js';
import { createEventBus, EV } from './core/eventBus.js';
import { createSaveSystem, getBrowserStorage } from './core/save.js';
import { SAVE_VERSION, MIGRATIONS, createDefaultSave } from './core/schema.js';
import { createAuthProvider } from './net/auth.js';
import { createBackend } from './net/backend.js';
import { createCloudSync, replaceInPlace } from './net/cloudSync.js';
import { createLLM } from './llm/index.js';
import { createStoryEngine } from './story/engine.js';
import { createSocialSystem } from './story/social.js';
import { validateSocialPack } from './story/socialGraph.js';
import { SOCIAL_CIRCLE } from './data/social.js';
import { createRegistry } from './story/registry.js';
import { createMediaLibrary } from './story/media.js';
import { sampleLibrary } from './data/mediaSamples.js';
import { validateHeroine } from './story/heroineSchema.js';
import { validateStory } from './story/storySchema.js';
import { createWallet } from './economy/wallet.js';
import { createTurnsGate } from './economy/turns.js';
import { createAdsProvider } from './economy/ads.js';
import { createFilters } from './compliance/filter.js';
import { createSessionTimer } from './compliance/sessionTimer.js';
import { HEROINES } from './data/heroines/index.js';
import { STORIES } from './data/stories/index.js';
import { createVoiceService } from './voice/service.js';
import { createChatPhotoService } from './net/chatPhotos.js';
import { createVoicePlayer } from './voice/player.js';
import { createApp } from './ui/app.js';
import { initOverlays, modal } from './ui/components/overlays.js';
import { splashScreen } from './ui/screens/splash.js';
import { homeScreen } from './ui/screens/home.js';
import { storyDetailScreen } from './ui/screens/storyDetail.js';
import { identityScreen } from './ui/screens/identity.js';
import { selectScreen } from './ui/screens/select.js';
import { profileScreen } from './ui/screens/profile.js';
import { storyScreen } from './ui/screens/story.js';
import { galleryScreen, recollectScreen } from './ui/screens/gallery.js';
import { settingsScreen } from './ui/screens/settings.js';

const cfg = CONFIG;
const bus = createEventBus();
const storage = getBrowserStorage();
const stageCount = cfg.affection.stages.length;

// 1. identity + backend
const auth = createAuthProvider({ storage, key: cfg.backend.playerIdKey });
const { playerId } = auth.initSync();
// 2. content registry
const registry = createRegistry({ heroines: HEROINES, stories: STORIES, stageCount, stages: cfg.affection.stages, storage, cacheKey: cfg.backend.registryCacheKey });
// mock backend: a small sample media library per heroine (live: GET /v1/heroines/{id}/media)
const backend = createBackend(cfg, { getPlayerId: () => auth.getPlayerId(), storage, mediaFor: (hid) => sampleLibrary(registry.getHeroine(hid), registry.stories()) });
const media = createMediaLibrary({ backend, getHeroine: registry.getHeroine });
registry.loadCache();
for (const h of HEROINES) {
  const errs = validateHeroine(h, stageCount);
  if (errs.length) console.warn(`[heroine:${h.id}]`, errs);
}
for (const s of STORIES) {
  const errs = validateStory(s, { getHeroine: registry.getHeroine, stages: cfg.affection.stages });
  if (errs.length) console.warn(`[story:${s.id}]`, errs);
}

// 3. local save + engine
const saves = createSaveSystem({
  storage,
  key: cfg.app.saveKey,
  version: SAVE_VERSION,
  migrations: MIGRATIONS,
  createDefault: () => createDefaultSave(Date.now()),
  onWrite: (d) => bus.emit(EV.SAVE, d),
});
const save = saves.load();

const wallet = createWallet(cfg.economy);
wallet.refreshDaily(save.wallet);
const turns = createTurnsGate({ authority: resolveTurnsAuthority(cfg), wallet, cost: cfg.economy.costPerMessage });
const llm = createLLM(cfg, {
  onStatus: (s) => bus.emit(EV.LLM_STATUS, s),
  headers: () => auth.headers(),
  onMeta: ({ turnsRemaining }) => turns.noteServerBalance(turnsRemaining),
});
// in-chat live photos: same backend adapter (live: POST {gateway}/v1/chat-photo, mock: a library photo)
const chatPhotos = createChatPhotoService({ backend, enabled: cfg.chatMedia?.enabled !== false });
// social circle (supplement 6): one graph over every registered heroine; remote heroines join via heroine.social
for (const e of validateSocialPack(SOCIAL_CIRCLE, { knownIds: new Set(HEROINES.map((h) => h.id)) })) console.warn('[social]', e);
const social = cfg.social?.enabled === false ? null : createSocialSystem({ cfg: cfg.social, packs: [SOCIAL_CIRCLE], heroines: registry.heroines, getHeroine: registry.getHeroine, stages: cfg.affection.stages, affectionCfg: cfg.affection });
const engine = createStoryEngine({ cfg, llm, wallet, turns, filters: createFilters(cfg.compliance), getHeroine: registry.getHeroine, getStory: registry.getStory, getMedia: media.get, chatPhotos, social });
// voice messages: same backend adapter (live: POST {llm.baseUrl}/v1/tts, mock: speechSynthesis)
const voiceService = createVoiceService({ backend, cfg });
const voice = { service: voiceService, player: createVoicePlayer({ service: voiceService }) };
const sync = createCloudSync({ backend, getPlayerId: () => auth.getPlayerId(), saves, version: SAVE_VERSION, debounceMs: cfg.backend.saveDebounceMs, onStatus: (s) => bus.emit(EV.SYNC, s) });

const SESSION_KEY = 'lalxs.session';
let initialActiveMs = 0;
try {
  initialActiveMs = Number(sessionStorage.getItem(SESSION_KEY)) || 0;
} catch {
  /* no sessionStorage */
}
const timer = createSessionTimer({
  thresholdsMin: cfg.compliance.restReminderMinutes,
  initialActiveMs,
  onRemind: ({ minutes }) => bus.emit(EV.REST_REMINDER, { minutes }),
});

// 4. online boot (runs while the splash is on screen)
async function onlineBoot() {
  const [reg, boot] = await Promise.all([registry.sync(backend), sync.boot(save)]);
  if (boot.source === 'cloud') replaceInPlace(save, boot.save);
  wallet.refreshDaily(save.wallet);
  if (reg.ok) bus.emit(EV.REGISTRY, reg.report);
  if (saves.lastMigrationSteps.length) console.info('[save] migrated', saves.lastMigrationSteps.join(', '));
  console.info(`[sync] save from ${boot.source} (${boot.reason}), status ${boot.status}; registry ${registry.version}`);
  const added = reg.ok ? reg.report.heroines.added.length : 0;
  let msg = '';
  if (boot.source === 'cloud') msg = '已从云端恢复存档';
  else if (boot.reason === 'offline' && backend.mode === 'live') msg = '网络不可用，本次进度仅保存在本机';
  if (added) msg = `${msg ? `${msg} · ` : ''}新增 ${added} 位角色`;
  return { boot, registry: reg, toast: msg };
}

let writeTimer = 0;
const ctx = {
  cfg,
  bus,
  save,
  engine,
  llm,
  wallet,
  turns,
  ads: createAdsProvider(cfg.economy),
  timer,
  registry,
  media,
  voice,
  chatPhotos,
  backend,
  auth,
  playerId,
  sync,
  get heroines() {
    return registry.heroines();
  },
  get stories() {
    return registry.stories();
  },
  getHeroine: registry.getHeroine,
  getStory: registry.getStory,
  storyForHeroine: registry.storyForHeroine,
  storiesForHeroine: registry.storiesForHeroine,
  /** Call after every meaningful mutation: stamps updatedAt, writes locally, debounce-uploads. */
  persist() {
    save.updatedAt = Date.now();
    clearTimeout(writeTimer);
    writeTimer = setTimeout(() => saves.write(save), 120);
    sync.schedule(save);
  },
  ready: null,
  nav: null,
};
ctx.ready = onlineBoot().catch((err) => {
  console.warn('[boot] online boot failed', err);
  return null;
});

const root = document.getElementById('app');
initOverlays(root);
// autoplay policy: voice only auto-plays after the player's first interaction with the page
for (const type of ['pointerdown', 'keydown', 'touchstart']) root.addEventListener(type, () => voice.player.markInteracted(), { once: true, passive: true });
// no in-game image download / export: no "save image" context menu anywhere in the game
// (text fields keep theirs, for paste)
root.addEventListener('contextmenu', (e) => {
  if (!e.target?.closest?.('input, textarea')) e.preventDefault();
});
const app = createApp(root, ctx, {
  splash: splashScreen,
  home: homeScreen,
  storyDetail: storyDetailScreen,
  identity: identityScreen,
  select: selectScreen,
  profile: profileScreen,
  story: storyScreen,
  gallery: galleryScreen,
  recollect: recollectScreen,
  settings: settingsScreen,
});

bus.on(EV.REST_REMINDER, ({ minutes }) => {
  modal({
    title: '休息一下吧',
    body: `你已经连续游玩 ${minutes} 分钟了。起来走走、喝杯水，让眼睛休息一会儿。她会在这里等你。`,
    actions: [{ label: '好的，休息一下', kind: 'gold', value: true }],
  });
});

const flushAll = () => {
  clearTimeout(writeTimer);
  saves.write(save);
  sync.flush(save, { keepalive: true });
};
timer.start({ intervalMs: 15000 });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    timer.pause();
    flushAll();
  } else timer.resume();
});
setInterval(() => {
  try {
    sessionStorage.setItem(SESSION_KEY, String(timer.activeMs));
  } catch {
    /* ignore */
  }
}, 15000);
globalThis.addEventListener?.('pagehide', flushAll);

app.nav('splash', {}, { dir: 'fade' });

console.info(`[${cfg.app.title}] v${cfg.app.version} · LLM ${llm.mode} · backend ${backend.mode} · turns ${turns.authority} · player ${playerId.slice(0, 8)}`);
