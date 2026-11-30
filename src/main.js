/**
 * Bootstrap: wires config -> core -> llm -> story -> economy -> compliance -> UI.
 * This is the only module that knows about every layer.
 */
import { CONFIG } from './config.js';
import { createEventBus, EV } from './core/eventBus.js';
import { createSaveSystem, getBrowserStorage } from './core/save.js';
import { SAVE_VERSION, MIGRATIONS, createDefaultSave } from './core/schema.js';
import { createLLM } from './llm/index.js';
import { createStoryEngine } from './story/engine.js';
import { validateHeroine } from './story/heroineSchema.js';
import { createWallet } from './economy/wallet.js';
import { createAdsProvider } from './economy/ads.js';
import { createFilters } from './compliance/filter.js';
import { createSessionTimer } from './compliance/sessionTimer.js';
import { HEROINES, getHeroine } from './data/heroines/index.js';
import { createApp } from './ui/app.js';
import { initOverlays, modal } from './ui/components/overlays.js';
import { splashScreen } from './ui/screens/splash.js';
import { selectScreen } from './ui/screens/select.js';
import { profileScreen } from './ui/screens/profile.js';
import { storyScreen } from './ui/screens/story.js';
import { galleryScreen, recollectScreen } from './ui/screens/gallery.js';
import { settingsScreen } from './ui/screens/settings.js';

const cfg = CONFIG;
const bus = createEventBus();

for (const h of HEROINES) {
  const errs = validateHeroine(h, cfg.affection.stages.length);
  if (errs.length) console.warn(`[heroine:${h.id}]`, errs);
}

const saves = createSaveSystem({
  storage: getBrowserStorage(),
  key: cfg.app.saveKey,
  version: SAVE_VERSION,
  migrations: MIGRATIONS,
  createDefault: () => createDefaultSave(Date.now()),
  onWrite: (d) => bus.emit(EV.SAVE, d),
});
const save = saves.load();

const wallet = createWallet(cfg.economy);
wallet.refreshDaily(save.wallet);
const llm = createLLM(cfg, { onStatus: (s) => bus.emit(EV.LLM_STATUS, s) });
const engine = createStoryEngine({ cfg, llm, wallet, filters: createFilters(cfg.compliance), getHeroine });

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

let writeTimer = 0;
const ctx = {
  cfg,
  bus,
  save,
  engine,
  llm,
  wallet,
  ads: createAdsProvider(cfg.economy),
  timer,
  heroines: HEROINES,
  getHeroine,
  persist() {
    clearTimeout(writeTimer);
    writeTimer = setTimeout(() => saves.write(save), 120);
  },
  nav: null,
};

const root = document.getElementById('app');
initOverlays(root);
const app = createApp(root, ctx, {
  splash: splashScreen,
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

timer.start({ intervalMs: 15000 });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    timer.pause();
    saves.write(save);
  } else timer.resume();
});
setInterval(() => {
  try {
    sessionStorage.setItem(SESSION_KEY, String(timer.activeMs));
  } catch {
    /* ignore */
  }
}, 15000);
globalThis.addEventListener?.('pagehide', () => saves.write(save));

app.nav('splash', {}, { dir: 'fade' });

if (saves.lastMigrationSteps.length) console.info('[save] migrated', saves.lastMigrationSteps.join(', '));
console.info(`[${cfg.app.title}] v${cfg.app.version} · LLM mode: ${llm.mode}`);
