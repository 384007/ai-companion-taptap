/**
 * Play-session timer with rest reminders (anti-addiction courtesy, default 60 / 120 minutes).
 * Only counts time while active (page visible). `tick()` is driven by an interval in the browser
 * and called directly in tests with an injected clock.
 */
export function createSessionTimer({ thresholdsMin = [60, 120], now = () => Date.now(), onRemind, initialActiveMs = 0 } = {}) {
  let activeMs = initialActiveMs;
  let last = null;
  let running = false;
  const fired = new Set(thresholdsMin.filter((m) => initialActiveMs >= m * 60000));
  let interval = null;

  function tick() {
    if (!running) return;
    const t = now();
    if (last != null) activeMs += Math.max(0, t - last);
    last = t;
    for (const m of thresholdsMin) {
      if (!fired.has(m) && activeMs >= m * 60000) {
        fired.add(m);
        onRemind?.({ minutes: m, activeMs });
      }
    }
  }

  return {
    start({ intervalMs = 15000, autoInterval = true } = {}) {
      if (running) return;
      running = true;
      last = now();
      if (autoInterval && typeof setInterval !== 'undefined') interval = setInterval(tick, intervalMs);
    },
    pause() {
      tick();
      running = false;
      last = null;
    },
    resume() {
      if (running) return;
      running = true;
      last = now();
    },
    stop() {
      this.pause();
      if (interval) clearInterval(interval);
      interval = null;
    },
    tick,
    get activeMs() {
      return activeMs;
    },
    get activeMinutes() {
      return Math.floor(activeMs / 60000);
    },
  };
}
