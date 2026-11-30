/**
 * Cloud save sync.
 *
 *   boot(local)  — on launch: fetch the cloud save, migrate it, keep the newer of local/cloud by
 *                  `updatedAt` (last-writer-wins), upload local when it is newer. If the cloud is
 *                  unreachable the session stays local-only and sync resumes on the next launch.
 *   schedule(s)  — after every meaningful mutation: debounced upload of the full versioned save.
 *   flush(s)     — immediate upload (page hide / app background), skipped when nothing changed.
 *
 * Conflict rule: newer `updatedAt` wins; on a tie the local copy is kept and nothing is uploaded.
 * A cloud save written by a newer client (higher schema version) is never overwritten.
 */

export const SYNC = {
  IDLE: 'idle',
  SYNCING: 'syncing',
  SYNCED: 'synced',
  PENDING: 'pending',
  OFFLINE: 'offline',
  ERROR: 'error',
  BLOCKED: 'blocked', // cloud holds a save from a newer client version
};

export const saveStamp = (s) => Number(s?.updatedAt) || 0;

/** Pure conflict resolution. Returns { winner: 'local'|'remote', reason }. */
export function resolveConflict(local, remote) {
  if (!remote) return { winner: 'local', reason: 'no_remote' };
  const l = saveStamp(local);
  const r = saveStamp(remote);
  if (r > l) return { winner: 'remote', reason: 'remote_newer' };
  if (l > r) return { winner: 'local', reason: 'local_newer' };
  return { winner: 'local', reason: 'same' };
}

/** Replace the contents of `target` with `src`, keeping the object identity the UI holds on to. */
export function replaceInPlace(target, src) {
  for (const k of Object.keys(target)) delete target[k];
  Object.assign(target, src);
  return target;
}

export function createCloudSync({
  backend,
  getPlayerId,
  saves,
  version,
  debounceMs = 1500,
  timers = { setTimeout: (f, ms) => setTimeout(f, ms), clearTimeout: (t) => clearTimeout(t) },
  onStatus,
}) {
  let status = SYNC.IDLE;
  let enabled = false;
  let timer = null;
  let chain = Promise.resolve();
  let lastSynced = -1; // updatedAt of the last successful upload / download
  let lastError = '';
  let uploads = 0;

  const setStatus = (s, extra = {}) => {
    status = s;
    onStatus?.({ status: s, lastSynced, error: lastError, ...extra });
  };

  function upload(save, { keepalive = false, force = false } = {}) {
    const run = async () => {
      const stamp = saveStamp(save);
      if (!force && stamp === lastSynced) return { skipped: true };
      const body = JSON.parse(JSON.stringify(save));
      setStatus(SYNC.SYNCING);
      try {
        await backend.putSave(getPlayerId(), body, { keepalive });
        uploads += 1;
        lastSynced = stamp;
        lastError = '';
        setStatus(SYNC.SYNCED);
        return { ok: true };
      } catch (err) {
        lastError = err?.message || String(err);
        setStatus(err?.offline ? SYNC.PENDING : SYNC.ERROR);
        return { ok: false, error: lastError };
      }
    };
    chain = chain.then(run, run);
    return chain;
  }

  return {
    get status() {
      return status;
    },
    get enabled() {
      return enabled;
    },
    get uploads() {
      return uploads;
    },
    get lastError() {
      return lastError;
    },

    /**
     * @returns {Promise<{ save, source:'local'|'cloud', reason, status }>} — `save` is the copy to use.
     * The caller swaps it into its live save object (see replaceInPlace).
     */
    async boot(local) {
      setStatus(SYNC.SYNCING);
      let raw;
      try {
        raw = await backend.getSave(getPlayerId());
      } catch (err) {
        enabled = false;
        lastError = err?.message || String(err);
        setStatus(SYNC.OFFLINE);
        return { save: local, source: 'local', reason: 'offline', status };
      }
      let remote = null;
      let migrated = false;
      if (raw) {
        if (Number(raw.version) > version) {
          enabled = false; // never clobber a save written by a newer client
          lastError = `cloud save v${raw.version} is newer than supported v${version}`;
          setStatus(SYNC.BLOCKED);
          return { save: local, source: 'local', reason: 'remote_newer_version', status };
        }
        try {
          remote = saves.normalize(raw);
          migrated = Number(raw.version) !== version;
        } catch (err) {
          lastError = `cloud save unreadable: ${err?.message || err}`;
          remote = null; // corrupt cloud copy: the local save replaces it below
        }
      }
      enabled = true;
      const { winner, reason } = resolveConflict(local, remote);
      if (winner === 'remote') {
        const written = saves.write(remote);
        const adopted = { ...remote, savedAt: written.savedAt };
        lastSynced = migrated ? -1 : saveStamp(adopted);
        if (migrated) await upload(adopted, { force: true });
        else setStatus(SYNC.SYNCED);
        return { save: adopted, source: 'cloud', reason, status };
      }
      if (reason === 'same') {
        lastSynced = saveStamp(local);
        setStatus(SYNC.SYNCED);
      } else {
        await upload(local, { force: true });
      }
      return { save: local, source: 'local', reason, status };
    },

    /** Debounced upload after a meaningful mutation. No-op when the session is offline. */
    schedule(save) {
      if (!enabled) return false;
      if (timer) timers.clearTimeout(timer);
      setStatus(SYNC.PENDING);
      timer = timers.setTimeout(() => {
        timer = null;
        upload(save);
      }, debounceMs);
      return true;
    },

    /** Upload now (cancels a pending debounce). */
    async flush(save, { keepalive = false } = {}) {
      if (!enabled) return { skipped: true };
      if (timer) {
        timers.clearTimeout(timer);
        timer = null;
      }
      return upload(save, { keepalive });
    },

    /** Wait for queued uploads (tests and diagnostics). */
    idle() {
      return chain;
    },
  };
}
