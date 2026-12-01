/**
 * MOCK backend adapter — an in-process stand-in for the gateway with the same interface as
 * createHttpBackend. It keeps the "cloud" in the storage it is given (localStorage in the browser,
 * memory in tests), so cloud saves survive reloads and every online flow runs offline.
 *
 * Test hooks: `server` exposes the stored state; `setOffline(true)` makes every call fail like a
 * network outage; `remoteHeroines` / `remoteStories` simulate heroines added server-side.
 */
import { BackendError } from './http.js';

export function createMockBackend({
  storage = null,
  key = 'lalxs.mockServer',
  latencyMs = 0,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  version = 'mock-1',
  remoteHeroines = [],
  remoteStories = [],
  mediaFor = null, // (heroineId) => { photos, videos } — the sample library in mock mode
} = {}) {
  let offline = false;
  const mem = { saves: {}, adRewards: {}, log: [] };
  const load = () => {
    if (!storage) return mem;
    try {
      const raw = storage.getItem(key);
      const v = raw ? JSON.parse(raw) : null;
      return v && typeof v === 'object' ? { saves: {}, adRewards: {}, log: [], ...v } : { saves: {}, adRewards: {}, log: [] };
    } catch {
      return { saves: {}, adRewards: {}, log: [] };
    }
  };
  const store = (state) => {
    if (!storage) return;
    try {
      storage.setItem(key, JSON.stringify({ saves: state.saves, adRewards: state.adRewards }));
    } catch {
      /* quota: the mock cloud is best-effort */
    }
  };
  const state = () => (storage ? load() : mem);

  async function gate(op) {
    if (latencyMs) await sleep(latencyMs);
    if (offline) throw new BackendError(`${op}: network: mock offline`, { offline: true });
    mem.log.push(op);
  }

  return {
    mode: 'mock',
    get log() {
      return mem.log;
    },
    get server() {
      return state();
    },
    setOffline(v) {
      offline = Boolean(v);
    },
    setRemote({ heroines, stories, version: ver } = {}) {
      if (heroines) remoteHeroines = heroines;
      if (stories) remoteStories = stories;
      if (ver) version = ver;
    },
    async fetchRegistry() {
      await gate('registry');
      return structuredClone({ version, heroines: remoteHeroines, stories: remoteStories });
    },
    async getSave(playerId) {
      await gate('getSave');
      const s = state().saves[playerId];
      return s ? structuredClone(s) : null;
    },
    async putSave(playerId, save) {
      await gate('putSave');
      const st = state();
      st.saves[playerId] = structuredClone(save);
      store(st);
      return { ok: true, updatedAt: save.updatedAt };
    },
    async fetchMedia(heroineId) {
      await gate('media');
      const lib = mediaFor ? mediaFor(heroineId) : null;
      return lib ? structuredClone(lib) : null;
    },
    /** Mock voice: no audio file; the client speaks the line with speechSynthesis. */
    async fetchVoice(heroineId, text) {
      await gate('voice');
      if (!heroineId || !String(text || '').trim()) throw new BackendError('tts: HTTP 400', { status: 400 });
      return { synth: true };
    },
    /** Mock live photo: no gateway call; the client sends one of her library photos instead. */
    async fetchChatPhoto({ heroineId, hint } = {}) {
      await gate('chatPhoto');
      if (!heroineId || !String(hint || '').trim()) return { ok: false, status: 400, error: 'bad_request' };
      return { ok: true, substitute: true };
    },
    async reportAdReward(playerId, placement) {
      await gate('adReward');
      const st = state();
      st.adRewards[playerId] = (st.adRewards[playerId] || 0) + 1;
      store(st);
      return { ok: true, placement };
    },
  };
}
