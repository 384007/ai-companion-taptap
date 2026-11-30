/**
 * Model router: ordered model list, per-model timeout, retry, failure cooldown,
 * automatic fallback to the next model.
 *
 * complete(messages, { meta }) -> { text, model, attempts }
 */
export class AllModelsFailedError extends Error {
  constructor(attempts) {
    super(`All models failed: ${attempts.map((a) => `${a.model}:${a.error}`).join(' | ')}`);
    this.name = 'AllModelsFailedError';
    this.attempts = attempts;
  }
}

function withTimeout(run, ms) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      ctrl?.abort();
      const e = new Error('timeout');
      e.retryable = true;
      reject(e);
    }, ms);
  });
  return Promise.race([run(ctrl?.signal), timeout]).finally(() => clearTimeout(timer));
}

export function createRouter({
  models,
  provider,
  retriesPerModel = 1,
  retryDelayMs = 0,
  cooldownMs = 60000,
  now = () => Date.now(),
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  onAttempt,
}) {
  if (!models?.length) throw new Error('router: empty model list');
  const cooldownUntil = new Map();
  const lastOk = { model: null };

  function order() {
    const t = now();
    const ready = models.filter((m) => !(cooldownUntil.get(m.id) > t));
    if (ready.length) return { list: ready, skipped: models.filter((m) => !ready.includes(m)) };
    // Everything is cooling down: try the one whose cooldown ends first rather than failing outright.
    const soonest = [...models].sort((a, b) => cooldownUntil.get(a.id) - cooldownUntil.get(b.id))[0];
    return { list: [soonest], skipped: models.filter((m) => m !== soonest) };
  }

  return {
    get lastModel() {
      return lastOk.model;
    },
    cooldowns() {
      return Object.fromEntries(cooldownUntil);
    },
    resetCooldowns() {
      cooldownUntil.clear();
    },
    async complete(messages, { meta } = {}) {
      const attempts = [];
      const { list, skipped } = order();
      for (const m of skipped) attempts.push({ model: m.id, error: 'cooldown', skipped: true });

      for (const model of list) {
        const tries = 1 + Math.max(0, retriesPerModel);
        for (let i = 0; i < tries; i++) {
          onAttempt?.({ model: model.id, attempt: i + 1 });
          try {
            const text = await withTimeout((signal) => provider.chat({ model, messages, signal, meta }), model.timeoutMs ?? 20000);
            cooldownUntil.delete(model.id);
            lastOk.model = model.id;
            attempts.push({ model: model.id, ok: true });
            return { text, model: model.id, attempts };
          } catch (err) {
            attempts.push({ model: model.id, error: err?.message || String(err) });
            if (err?.fatal) {
              // account-level refusal (e.g. turns exhausted): another model would answer the same
              err.attempts = attempts;
              throw err;
            }
            if (err?.retryable === false) break; // config error: go straight to next model
            if (i < tries - 1 && retryDelayMs) await sleep(retryDelayMs);
          }
        }
        cooldownUntil.set(model.id, now() + cooldownMs);
      }
      throw new AllModelsFailedError(attempts);
    },
  };
}
