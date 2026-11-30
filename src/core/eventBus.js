/** Minimal synchronous event bus. Handlers that throw are isolated from each other. */
export function createEventBus() {
  const map = new Map();
  const bus = {
    on(type, fn) {
      if (!map.has(type)) map.set(type, new Set());
      map.get(type).add(fn);
      return () => bus.off(type, fn);
    },
    once(type, fn) {
      const off = bus.on(type, (p) => {
        off();
        fn(p);
      });
      return off;
    },
    off(type, fn) {
      map.get(type)?.delete(fn);
    },
    emit(type, payload) {
      for (const fn of [...(map.get(type) || []), ...(map.get('*') || [])]) {
        try {
          fn(payload, type);
        } catch (err) {
          console.error(`[bus] handler for "${type}" failed`, err);
        }
      }
    },
    clear() {
      map.clear();
    },
  };
  return bus;
}

/** App-wide event names. */
export const EV = {
  SCREEN: 'screen:change',
  SAVE: 'save:written',
  AFFECTION: 'affection:changed',
  STAGE_UP: 'affection:stage-up',
  HEART_EVENT: 'story:heart-event',
  EPISODE_CLOSED: 'story:episode-closed',
  EPISODE_OPENED: 'story:episode-opened',
  WALLET: 'economy:wallet',
  REST_REMINDER: 'compliance:rest-reminder',
  LLM_STATUS: 'llm:status',
  UNLOCK: 'gallery:unlock',
  SYNC: 'net:sync-status',
  REGISTRY: 'net:registry-updated',
};
