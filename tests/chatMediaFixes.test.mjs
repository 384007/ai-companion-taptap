/**
 * Supplement 5 follow-up fixes (live smoke test):
 *   A. the in-chat media viewer has an explicit × and closes on a backdrop tap;
 *   B. a promised live photo renders in the same turn, right after her reply (before the episode card);
 *   C. the「让她发张照片」chip also shows in free chat when the conversation references photos / places / objects.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initOverlays, sheet } from '../src/ui/components/overlays.js';
import { openMediaViewer } from '../src/ui/components/mediaViewer.js';
import { awaitPromisedPhoto, withPhotoChip, photoWorthy } from '../src/story/chatMedia.js';
import { createChatPhotoService } from '../src/net/chatPhotos.js';
import { createMockBackend } from '../src/net/mockBackend.js';
import { normalizeLibrary } from '../src/story/media.js';
import { sampleLibrary } from '../src/data/mediaSamples.js';
import { getHeroine } from '../src/data/heroines/index.js';
import { STORIES } from '../src/data/stories/index.js';
import { makeEngine, testConfig, installFakeDom } from './helpers.mjs';

const cfg = testConfig({ surprise: { chance: 0, cooldownTurns: 6 } });
const cm = cfg.chatMedia;
const CHIP = cm.photoChip;

function walk(node, out = []) {
  out.push(node);
  for (const c of node.children || []) walk(c, out);
  return out;
}

/** Fake DOM + overlay host; requestAnimationFrame runs inline. */
function withOverlayHost(fn) {
  const uninstall = installFakeDom();
  const raf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (f) => (f(), 0);
  try {
    const host = document.createElement('div');
    initOverlays(host);
    return fn(host);
  } finally {
    globalThis.requestAnimationFrame = raf;
    uninstall();
  }
}

/** A wait() the test resolves by hand. */
function manualWait() {
  const waiters = [];
  const wait = (ms) => new Promise((r) => waiters.push({ ms, r }));
  return { wait, waiters, fire: (ms) => waiters.filter((w) => w.ms === ms).forEach((w) => w.r()) };
}
const tick = () => new Promise((r) => setImmediate(r));

export default [
  // ---------- A ----------
  ['A: the media viewer sheet has an explicit × close button; tapping it closes the sheet', () =>
    withOverlayHost((host) => {
      const entry = { id: 'v', url: 'https://cdn.example.test/v.mp4', kind: 'video', scene: 'seaside', poster: null };
      const sh = openMediaViewer(entry, { caption: '苏糖', title: '视 频' });
      const ov = host.children.find((c) => c.classList.contains('overlay'));
      assert.ok(ov.classList.contains('show'));
      const x = walk(ov).find((n) => n.classList?.contains('sheet-close'));
      assert.ok(x, 'close button present');
      assert.equal(x.tagName, 'BUTTON');
      assert.equal(x.getAttribute('aria-label'), '关闭');
      x.click();
      assert.equal(ov.classList.contains('show'), false, 'closing');
      assert.equal(typeof sh.close, 'function');
      return 'ok';
    })],
  ['A: tapping the backdrop outside the sheet (or the margin beside the photo) closes it; taps on the photo do not', () =>
    withOverlayHost((host) => {
      const entry = { id: 'v', url: 'https://cdn.example.test/v.mp4', kind: 'video', scene: 'seaside' };
      openMediaViewer(entry);
      const ov = host.children.find((c) => c.classList.contains('overlay'));
      const box = walk(ov).find((n) => n.classList?.contains('media-viewer'));
      for (const fn of ov.listeners.click) fn({ type: 'click', target: box });
      assert.ok(ov.classList.contains('show'), 'a tap on the media itself keeps it open');
      ov.click(); // target === the backdrop
      assert.equal(ov.classList.contains('show'), false, 'backdrop tap closes');
      openMediaViewer(entry);
      const ov2 = host.children.filter((c) => c.classList.contains('overlay')).at(-1);
      walk(ov2).find((n) => n.classList?.contains('media-viewer-wrap')).click();
      assert.equal(ov2.classList.contains('show'), false, 'the margin around the photo closes too');
      // plain sheets keep their behaviour: no × unless asked for, backdrop still closes
      sheet('菜 单', document.createElement('div'));
      const ov3 = host.children.filter((c) => c.classList.contains('overlay')).at(-1);
      assert.ok(!walk(ov3).some((n) => n.classList?.contains('sheet-close')));
      ov3.click();
      assert.equal(ov3.classList.contains('show'), false);
      const css = readFileSync(new URL('../src/styles/main.css', import.meta.url), 'utf8');
      assert.ok(css.includes('.sheet .sheet-close') && css.includes('.media-viewer-wrap'));
      return 'ok';
    })],

  // ---------- B ----------
  ['B: the promised photo is returned in the same turn when ready; slow -> hint then photo; too slow -> later; failure -> nothing', async () => {
    const beat = { type: 'photo', who: '@heroine', entry: { url: 'https://img.example.com/a.jpg', kind: 'photo' } };
    // ready right away (mock backend latency)
    let w = manualWait();
    let slow = 0;
    let p = awaitPromisedPhoto(Promise.resolve(beat), { waitMs: 8000, wait: w.wait, onSlow: () => slow++ });
    assert.equal(await p, beat);
    assert.equal(slow, 0);
    // arrives within the inline wait
    w = manualWait();
    let resolve;
    p = awaitPromisedPhoto(new Promise((r) => (resolve = r)), { waitMs: 8000, wait: w.wait, onSlow: () => slow++ });
    await tick();
    w.fire(0);
    await tick();
    assert.equal(slow, 1, 'hint shown once');
    resolve(beat);
    assert.equal(await p, beat);
    // slower than the inline wait: the turn moves on, the photo arrives as a later message
    w = manualWait();
    const late = [];
    p = awaitPromisedPhoto(new Promise((r) => (resolve = r)), { waitMs: 8000, wait: w.wait, onLate: (b) => late.push(b) });
    await tick();
    w.fire(0);
    await tick();
    w.fire(8000);
    assert.equal(await p, null);
    resolve(beat);
    await tick();
    assert.deepEqual(late, [beat]);
    // failures and "no request" are silent
    w = manualWait();
    assert.equal(await awaitPromisedPhoto(Promise.reject(new Error('x')), { wait: w.wait }), null);
    assert.equal(await awaitPromisedPhoto(Promise.resolve(null), { wait: w.wait }), null);
    assert.equal(await awaitPromisedPhoto(null, { wait: w.wait }), null);
    return late.length;
  }],
  ['B: the story screen shows the promised photo right after her reply, before the turn outcome (episode card / next opening)', () => {
    const src = readFileSync(new URL('../src/ui/screens/story.js', import.meta.url), 'utf8');
    const send = src.slice(src.indexOf('async function send('), src.indexOf('async function handleOutcome('));
    const iReq = send.indexOf('requestLivePhoto(res.photoRequest)');
    const iReply = send.indexOf('await play(res.beats');
    const iPhoto = send.indexOf('await showPromisedPhoto(');
    const iOutcome = send.indexOf('await handleOutcome(res)');
    assert.ok(iReq > 0 && iReq < iReply && iReply < iPhoto && iPhoto < iOutcome, 'request -> reply -> photo -> outcome');
    assert.ok(Number.isFinite(cfg.chatMedia.inlineWaitMs) && cfg.chatMedia.inlineWaitMs > 0);
    return cfg.chatMedia.inlineWaitMs;
  }],
  ['B: engine side — in mock mode the photo for a request that also closes the episode is deliverable before the next turn', async () => {
    const chatPhotos = createChatPhotoService({ backend: createMockBackend() });
    const SU = getHeroine('su-tang');
    const sample = normalizeLibrary(sampleLibrary(SU, STORIES));
    const { engine, save } = makeEngine({ cfg: testConfig({ story: { episodeLength: 1, episodeMinLength: 1 } }), getMedia: () => sample, chatPhotos });
    engine.enter(save, 'su-tang');
    const r = await engine.sendTurn(save, 'su-tang', '发张照片给我看看'); // character mode: closes episode 1 on this turn
    assert.ok(r.episode, 'this turn closes the episode');
    const beat = await engine.deliverPhoto(save, 'su-tang', r.photoRequest);
    assert.equal(beat.type, 'photo');
    const turn = save.heroines['su-tang'].turns.filter((t) => t.role === 'heroine').at(-1);
    assert.equal(turn.media?.[0]?.url, beat.entry.url, 'recorded on the reply that promised it');
    return beat.entry.source;
  }],

  // ---------- C ----------
  ['C: chip conditions — scheduled rule unchanged; contextual rule when photos / places / objects come up, with a gap', () => {
    const W = (list, totalTurns, extra = {}) => withPhotoChip(list, { totalTurns, cm, ...extra });
    // scheduled (supplement 5) unchanged
    assert.deepEqual(W(['a', 'b'], 3), ['a', 'b', CHIP]);
    assert.deepEqual(W(['a', 'b'], 4), ['a', 'b']);
    assert.deepEqual(W(['a'], 3), ['a']);
    // contextual: the player's line or her reply
    assert.ok(photoWorthy('我在海边散步', cm.chipContextWords));
    assert.ok(photoWorthy('窗外下雪了', cm.chipContextWords));
    assert.ok(photoWorthy('你今天的裙子', cm.chipContextWords));
    assert.ok(!photoWorthy('你好呀', cm.chipContextWords));
    assert.ok(!photoWorthy('花', cm.chipContextWords), 'single-character scene words do not count');
    assert.deepEqual(W(['a', 'b', 'c'], 2, { input: '我刚到咖啡店' }), ['a', 'b', CHIP], 'turn 2, not on schedule');
    assert.deepEqual(W(['a'], 4, { context: '今天的晚霞很好看' }), ['a', CHIP], 'her reply counts; one suggestion is enough');
    assert.deepEqual(W([], 4, { input: '海边' }), [], 'never a chip-only set');
    assert.deepEqual(W(['a', 'b'], 4, { input: '海边', lastPhotoTurn: 3 }), ['a', 'b'], 'not right after a photo');
    assert.deepEqual(W(['a', 'b'], 4, { input: '海边', lastChipTurn: 2 }), ['a', 'b'], 'not within the gap of the last offer');
    assert.deepEqual(W(['a', 'b'], 5, { input: '海边', lastChipTurn: 2 }), ['a', 'b', CHIP]);
    assert.deepEqual(W(['a', 'b'], 4, { input: '海边的照片发我' }), ['a', 'b'], 'not when she was just asked');
    assert.deepEqual(withPhotoChip(['a', 'b'], { totalTurns: 4, input: '海边', cm: { ...cm, chipContext: false } }), ['a', 'b']);
    assert.deepEqual(withPhotoChip(['a', 'b'], { totalTurns: 4, input: '海边', cm: { ...cm, enabled: false } }), ['a', 'b']);
    return cm.chipContextGap;
  }],
  ['C: in 4 free-chat turns that talk about places and things, the chip shows up (character mode and story mode)', async () => {
    const lines = ['你好', '我刚从海边回来', '今天的晚霞特别好看', '你在咖啡店吗'];
    const run = async (opts) => {
      const { engine, save } = makeEngine({ cfg });
      engine.enter(save, 'su-tang', opts);
      const seen = [];
      for (const t of lines) {
        for (let p = opts.storyId && engine.pendingChoice(save, 'su-tang', opts); p; p = engine.pendingChoice(save, 'su-tang', opts)) await engine.choose(save, 'su-tang', p.options[0].id, opts);
        const r = await engine.sendTurn(save, 'su-tang', t, opts);
        seen.push(r.suggestions.includes(CHIP));
      }
      return seen;
    };
    const free = await run({});
    const story = await run({ storyId: 'sugar-and-flowers' });
    assert.ok(free.some(Boolean), `character mode: ${free}`);
    assert.ok(story.some(Boolean), `story mode: ${story}`);
    assert.ok(free.filter(Boolean).length <= 2 && story.filter(Boolean).length <= 2, 'not on every turn');
    return { free, story };
  }],
];
