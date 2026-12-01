/** Cloud saves: boot-time conflict resolution, debounced upload, offline behaviour, HTTP contract, player id. */
import assert from 'node:assert/strict';
import { createSaveSystem, createMemoryStorage, migrate } from '../src/core/save.js';
import { SAVE_VERSION, MIGRATIONS, createDefaultSave } from '../src/core/schema.js';
import { createCloudSync, resolveConflict, replaceInPlace, SYNC } from '../src/net/cloudSync.js';
import { createMockBackend } from '../src/net/mockBackend.js';
import { createHttpBackend } from '../src/net/httpBackend.js';
import { apiUrl } from '../src/net/http.js';
import { getOrCreatePlayerId, isUuid, uuidv4, createAnonymousAuthProvider, createTapTapAuthProvider } from '../src/net/auth.js';
import { seededRandom } from '../src/core/util.js';
import { makeTimers, fakeFetch, makeEngine } from './helpers.mjs';

const PID = '7f1c2a9e-3b4d-4e5f-8a6b-0c1d2e3f4a5b';
const BASE = 'https://gateway.example.test';

function setup({ backend = createMockBackend(), storage = createMemoryStorage(), timers = makeTimers() } = {}) {
  const saves = createSaveSystem({ storage, key: 's', version: SAVE_VERSION, migrations: MIGRATIONS, createDefault: () => createDefaultSave(0), now: () => 1 });
  const statuses = [];
  const sync = createCloudSync({ backend, getPlayerId: () => PID, saves, version: SAVE_VERSION, debounceMs: 1500, timers, onStatus: (s) => statuses.push(s.status) });
  return { backend, storage, saves, sync, timers, statuses };
}
const saveAt = (updatedAt, extra = {}) => ({ ...createDefaultSave(0), updatedAt, ...extra });

export default [
  ['resolveConflict: newer updatedAt wins, tie keeps local, missing remote keeps local', () => {
    const table = [
      resolveConflict(saveAt(5), null),
      resolveConflict(saveAt(5), saveAt(9)),
      resolveConflict(saveAt(9), saveAt(5)),
      resolveConflict(saveAt(7), saveAt(7)),
      resolveConflict(saveAt(0), saveAt(1)),
    ];
    assert.deepEqual(table.map((x) => x.winner), ['local', 'remote', 'local', 'local', 'remote']);
    return table.map((x) => x.reason);
  }],
  ['first launch, empty cloud: the local save is uploaded and sync is enabled', async () => {
    const { backend, sync } = setup();
    const local = saveAt(3, { lastHeroineId: 'su-tang' });
    const r = await sync.boot(local);
    assert.equal(r.source, 'local');
    assert.equal(r.reason, 'no_remote');
    assert.equal(sync.status, SYNC.SYNCED);
    assert.equal(backend.server.saves[PID].lastHeroineId, 'su-tang');
    assert.deepEqual(backend.log, ['getSave', 'putSave']);
    return r.reason;
  }],
  ['cloud newer than local: the cloud save is adopted, written locally, not re-uploaded', async () => {
    const backend = createMockBackend();
    await backend.putSave(PID, saveAt(50, { lastHeroineId: 'bai-yu' }));
    const { sync, saves } = setup({ backend });
    const live = saveAt(10, { lastHeroineId: 'su-tang' });
    const r = await sync.boot(live);
    assert.equal(r.source, 'cloud');
    replaceInPlace(live, r.save);
    assert.equal(live.lastHeroineId, 'bai-yu', 'same object, new contents');
    assert.equal(saves.load().lastHeroineId, 'bai-yu', 'persisted locally');
    assert.deepEqual(backend.log, ['putSave', 'getSave']);
    return r.reason;
  }],
  ['local newer than cloud: local wins and overwrites the cloud copy', async () => {
    const backend = createMockBackend();
    await backend.putSave(PID, saveAt(10, { lastHeroineId: 'old' }));
    const { sync } = setup({ backend });
    const r = await sync.boot(saveAt(99, { lastHeroineId: 'new' }));
    assert.equal(r.reason, 'local_newer');
    assert.equal(backend.server.saves[PID].lastHeroineId, 'new');
    return r.reason;
  }],
  ['equal timestamps: in sync, nothing uploaded', async () => {
    const backend = createMockBackend();
    await backend.putSave(PID, saveAt(42));
    const { sync } = setup({ backend });
    const r = await sync.boot(saveAt(42));
    assert.equal(r.reason, 'same');
    assert.equal(backend.log.filter((x) => x === 'putSave').length, 1, 'only the seeding put');
    assert.equal(sync.status, SYNC.SYNCED);
    return r.reason;
  }],
  ['mutations debounce into a single upload carrying the latest state', async () => {
    const { backend, sync, timers } = setup();
    const save = saveAt(1);
    await sync.boot(save);
    const before = sync.uploads;
    for (let i = 0; i < 5; i++) {
      save.updatedAt = 100 + i;
      save.lastHeroineId = `h${i}`;
      sync.schedule(save);
    }
    assert.equal(timers.pending, 1, 'one pending timer');
    assert.equal(sync.status, SYNC.PENDING);
    timers.runAll();
    await sync.idle();
    assert.equal(sync.uploads - before, 1);
    assert.equal(backend.server.saves[PID].lastHeroineId, 'h4');
    assert.equal(backend.server.saves[PID].updatedAt, 104);
    const skipped = await sync.flush(save);
    assert.equal(skipped.skipped, true, 'flush without changes does not upload');
    return sync.uploads - before;
  }],
  ['offline at launch: local only for the session, sync resumes on the next launch', async () => {
    const backend = createMockBackend();
    backend.setOffline(true);
    const storage = createMemoryStorage();
    const s1 = setup({ backend, storage });
    const save = saveAt(5);
    const r = await s1.sync.boot(save);
    assert.equal(r.reason, 'offline');
    assert.equal(s1.sync.status, SYNC.OFFLINE);
    save.updatedAt = 77;
    assert.equal(s1.sync.schedule(save), false, 'no uploads while offline');
    assert.equal(s1.timers.pending, 0);
    // next launch, network back: local (77) is newer than the empty cloud -> uploaded
    backend.setOffline(false);
    const s2 = setup({ backend, storage });
    const r2 = await s2.sync.boot(save);
    assert.equal(r2.reason, 'no_remote');
    assert.equal(backend.server.saves[PID].updatedAt, 77);
    return [r.reason, r2.reason];
  }],
  ['a failed upload after boot stays pending and the next flush retries it', async () => {
    const backend = createMockBackend();
    const { sync } = setup({ backend });
    const save = saveAt(1);
    await sync.boot(save);
    backend.setOffline(true);
    save.updatedAt = 200;
    await sync.flush(save);
    assert.equal(sync.status, SYNC.PENDING);
    backend.setOffline(false);
    await sync.flush(save);
    assert.equal(sync.status, SYNC.SYNCED);
    assert.equal(backend.server.saves[PID].updatedAt, 200);
    return sync.status;
  }],
  ['cloud save from a newer client is never overwritten; corrupt cloud save is replaced', async () => {
    const backend = createMockBackend();
    await backend.putSave(PID, { version: SAVE_VERSION + 1, updatedAt: 1 });
    const a = setup({ backend });
    const r = await a.sync.boot(saveAt(999));
    assert.equal(r.reason, 'remote_newer_version');
    assert.equal(a.sync.status, SYNC.BLOCKED);
    assert.equal(a.sync.schedule(saveAt(1000)), false);
    assert.equal(backend.server.saves[PID].version, SAVE_VERSION + 1, 'untouched');

    const b2 = createMockBackend();
    await b2.putSave(PID, 'garbage');
    const b = setup({ backend: b2 });
    const r2 = await b.sync.boot(saveAt(3, { lastHeroineId: 'local' }));
    assert.equal(r2.source, 'local');
    assert.equal(b2.server.saves[PID].lastHeroineId, 'local');
    return [r.reason, r2.reason];
  }],
  ['an older-version cloud save is migrated on download and re-uploaded at the current version', async () => {
    const backend = createMockBackend();
    const v3 = migrate({ version: 1, affection: { 'su-tang': 30 }, history: {} }, 3, MIGRATIONS).data;
    v3.savedAt = 500;
    await backend.putSave(PID, v3);
    const { sync } = setup({ backend });
    const r = await sync.boot(createDefaultSave(0));
    assert.equal(r.source, 'cloud');
    assert.equal(r.save.version, SAVE_VERSION);
    assert.equal(r.save.updatedAt, 500, 'v3->v4 derives updatedAt from savedAt');
    assert.deepEqual(r.save.stories, {});
    assert.equal(backend.server.saves[PID].version, SAVE_VERSION);
    return r.save.heroines['su-tang'].affection;
  }],
  ['schema v4: v3 saves gain updatedAt, stories, lastStoryId; V1 heroine threads untouched', () => {
    const v3 = { ...createDefaultSave(0), version: 3, savedAt: 1234, heroines: { 'gu-wanqing': { affection: 12 } } };
    delete v3.stories;
    delete v3.lastStoryId;
    delete v3.updatedAt;
    const { data, steps } = migrate(v3, SAVE_VERSION, MIGRATIONS);
    assert.deepEqual(steps, ['v3->v4', 'v4->v5']); // v5 (supplement 6) adds the social ledger on top
    assert.equal(data.updatedAt, 1234);
    assert.deepEqual(data.stories, {});
    assert.equal(data.lastStoryId, '');
    assert.equal(data.heroines['gu-wanqing'].affection, 12);
    assert.equal(createDefaultSave(5).updatedAt, 0, 'fresh installs never beat an existing cloud save');
    return data.version;
  }],
  ['http backend: GET 404 -> null; PUT sends the full versioned save to {base}/v1/saves/{playerId}', async () => {
    const store = {};
    const fetchImpl = fakeFetch((url, init) => {
      const id = decodeURIComponent(url.split('/').pop());
      if (init.method === 'PUT') {
        store[id] = JSON.parse(init.body);
        return { status: 200, body: { ok: true, updatedAt: store[id].updatedAt } };
      }
      return store[id] ? { status: 200, body: store[id] } : { status: 404, body: { error: 'not_found' } };
    });
    const b = createHttpBackend({ baseUrl: BASE, getPlayerId: () => PID, fetchImpl });
    assert.equal(await b.getSave(PID), null);
    const save = { ...createDefaultSave(0), updatedAt: 9 };
    assert.deepEqual(await b.putSave(PID, save), { ok: true, updatedAt: 9 });
    assert.equal((await b.getSave(PID)).version, SAVE_VERSION);
    const put = fetchImpl.calls[1];
    assert.equal(put.method, 'PUT');
    assert.equal(put.url, `${BASE}/v1/saves/${PID}`);
    assert.equal(put.headers['X-Player-Id'], PID);
    assert.equal(put.body.version, SAVE_VERSION);
    const err = createHttpBackend({ baseUrl: BASE, getPlayerId: () => PID, fetchImpl: fakeFetch(() => ({ status: 500, body: 'boom' })) });
    await assert.rejects(err.getSave(PID), (e) => e.status === 500 && !e.offline);
    const down = createHttpBackend({ baseUrl: BASE, getPlayerId: () => PID, fetchImpl: fakeFetch(() => new Error('ECONNREFUSED')) });
    await assert.rejects(down.getSave(PID), (e) => e.offline === true);
    assert.equal(apiUrl(`${BASE}/v1/`, '/v1/heroines'), `${BASE}/v1/heroines`);
    return fetchImpl.calls.map((c) => c.method);
  }],
  ['player identity: anonymous UUID created once and kept; TapTap binding is a stub', async () => {
    const storage = createMemoryStorage();
    const rnd = seededRandom(7);
    const first = getOrCreatePlayerId(storage, 'pid', () => uuidv4(rnd));
    const again = getOrCreatePlayerId(storage, 'pid', () => uuidv4(rnd));
    assert.equal(first.created, true);
    assert.equal(again.created, false);
    assert.equal(again.playerId, first.playerId);
    assert.ok(isUuid(first.playerId));
    assert.ok(isUuid(uuidv4()), 'platform UUID');
    storage.setItem('pid', 'not-a-uuid');
    assert.equal(getOrCreatePlayerId(storage, 'pid', () => PID).playerId, PID, 'invalid stored ids are replaced');
    const auth = createAnonymousAuthProvider({ storage, key: 'pid' });
    assert.deepEqual(auth.headers(), { 'X-Player-Id': PID });
    assert.equal(auth.isBound(), false);
    await assert.rejects(auth.bindTapTap());
    await assert.rejects(createTapTapAuthProvider().init(), /not implemented/);
    return first.playerId;
  }],
  ['story threads round-trip through the cloud with identity intact', async () => {
    const { engine, save } = makeEngine();
    engine.setIdentity(save, 'sugar-and-flowers', { nickname: '阿远', roleId: 'grower' });
    engine.enter(save, 'su-tang', { storyId: 'sugar-and-flowers' });
    save.updatedAt = 321;
    const backend = createMockBackend();
    await setup({ backend }).sync.boot(save);
    const other = setup({ backend });
    const r = await other.sync.boot(createDefaultSave(0));
    assert.equal(r.source, 'cloud');
    assert.deepEqual(r.save.stories['sugar-and-flowers'].identity, { nickname: '阿远', roleId: 'grower', customRole: '', skipped: false });
    assert.equal(r.save.lastStoryId, 'sugar-and-flowers');
    return r.save.stories['sugar-and-flowers'].identity;
  }],
];
