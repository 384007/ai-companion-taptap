/**
 * Player identity.
 *
 *   interface AuthProvider {
 *     kind: 'anonymous' | 'taptap'
 *     init(): Promise<{ playerId: string }>   // resolve the id for this device / account
 *     getPlayerId(): string                    // synchronous after init()
 *     headers(): { 'X-Player-Id': string }     // attached to every backend and chat request
 *     isBound(): boolean                       // true once linked to a platform account
 *     bindTapTap?(): Promise<{ playerId }>     // link the anonymous id to a TapTap account
 *   }
 *
 * V2.0 ships the anonymous provider: a random UUID created on first launch and kept in local
 * storage. TapTap login is an interface stub only (see createTapTapAuthProvider).
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(v) {
  return UUID_RE.test(String(v || ''));
}

/** RFC 4122 v4 UUID. Uses crypto.randomUUID / getRandomValues when available. */
export function uuidv4(rng) {
  const c = globalThis.crypto;
  if (!rng && typeof c?.randomUUID === 'function') return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (!rng && typeof c?.getRandomValues === 'function') c.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor((rng || Math.random)() * 256) & 0xff;
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Read the stored anonymous id, or create and store a new one. */
export function getOrCreatePlayerId(storage, key, makeId = uuidv4) {
  let id = null;
  try {
    id = storage.getItem(key);
  } catch {
    id = null;
  }
  if (isUuid(id)) return { playerId: id, created: false };
  const fresh = makeId();
  try {
    storage.setItem(key, fresh);
  } catch {
    /* storage unavailable: id lives for this session only */
  }
  return { playerId: fresh, created: true };
}

export function createAnonymousAuthProvider({ storage, key, makeId } = {}) {
  let playerId = '';
  let created = false;
  const provider = {
    kind: 'anonymous',
    async init() {
      if (!playerId) ({ playerId, created } = getOrCreatePlayerId(storage, key, makeId));
      return { playerId, created };
    },
    /** Synchronous init for boot code that cannot await. */
    initSync() {
      if (!playerId) ({ playerId, created } = getOrCreatePlayerId(storage, key, makeId));
      return { playerId, created };
    },
    getPlayerId() {
      if (!playerId) provider.initSync();
      return playerId;
    },
    get created() {
      return created;
    },
    headers() {
      return { 'X-Player-Id': provider.getPlayerId() };
    },
    isBound() {
      return false;
    },
    async bindTapTap() {
      // TODO(TapTap login): hand the anonymous id to createTapTapAuthProvider().bind() so the
      // server can merge this player's cloud save into the TapTap account.
      throw new Error('TapTap 登录尚未接入');
    },
  };
  return provider;
}

/**
 * TapTap login binding — INTERFACE STUB, not implemented in V2.0.
 *
 * TODO(TapTap login):
 *   1. Load the TapTap H5 login SDK at packaging time and call its login API to get an auth code.
 *   2. POST the code plus the current anonymous playerId to the backend (endpoint to be agreed with
 *      the server owner, e.g. POST {base}/v1/auth/taptap). The server returns the canonical
 *      playerId and merges the anonymous cloud save.
 *   3. Store the returned id under config.backend.playerIdKey so every later request uses it.
 */
export function createTapTapAuthProvider() {
  return {
    kind: 'taptap',
    available: false,
    async init() {
      throw new Error('TapTap login is not implemented in V2.0');
    },
    getPlayerId() {
      return '';
    },
    headers() {
      return {};
    },
    isBound() {
      return false;
    },
  };
}

/** Factory used by main.js. Future: return the TapTap provider when the SDK is present and bound. */
export function createAuthProvider({ storage, key }) {
  return createAnonymousAuthProvider({ storage, key });
}
