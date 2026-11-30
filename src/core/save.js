/**
 * Versioned save system with a migration chain.
 *
 * migrations: { [fromVersion]: (data) => dataAtFromVersionPlusOne }
 * load() walks the chain from the stored version up to `version`. Corrupt or
 * un-migratable saves are backed up under `${key}.corrupt.<ts>` and replaced by a fresh default.
 */

export function createMemoryStorage(seed = {}) {
  const m = new Map(Object.entries(seed));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    keys: () => [...m.keys()],
  };
}

export function getBrowserStorage() {
  try {
    const ls = globalThis.localStorage;
    const probe = '__lalxs_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return createMemoryStorage(); // private mode / sandboxed webview
  }
}

export function migrate(data, targetVersion, migrations) {
  let cur = data;
  let v = Number(cur?.version ?? 1);
  const steps = [];
  while (v < targetVersion) {
    const step = migrations[v];
    if (!step) throw new Error(`No migration from v${v}`);
    cur = step(structuredClone(cur));
    cur.version = v + 1;
    steps.push(`v${v}->v${v + 1}`);
    v += 1;
  }
  if (v > targetVersion) throw new Error(`Save v${v} is newer than supported v${targetVersion}`);
  return { data: cur, steps };
}

export function createSaveSystem({ storage, key, version, migrations, createDefault, now = () => Date.now(), onWrite }) {
  let lastSteps = [];
  return {
    get lastMigrationSteps() {
      return lastSteps;
    },
    /** Migrate an already-parsed save (e.g. downloaded from the cloud). Throws when it cannot be used. */
    normalize(obj) {
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('save is not an object');
      return migrate(obj, version, migrations).data;
    },
    load() {
      const raw = storage.getItem(key);
      lastSteps = [];
      if (raw == null) return createDefault();
      try {
        const parsed = JSON.parse(raw);
        const { data, steps } = migrate(parsed, version, migrations);
        lastSteps = steps;
        if (steps.length) storage.setItem(key, JSON.stringify(data));
        return data;
      } catch (err) {
        console.warn('[save] unreadable save, backing up and starting fresh', err);
        storage.setItem(`${key}.corrupt.${now()}`, raw);
        return createDefault();
      }
    },
    write(data) {
      const out = { ...data, version, savedAt: now() };
      storage.setItem(key, JSON.stringify(out));
      onWrite?.(out);
      return out;
    },
    /** Read the raw stored JSON without migrating (used for diagnostics). */
    peek() {
      return storage.getItem(key);
    },
    clear() {
      storage.removeItem(key);
    },
  };
}
