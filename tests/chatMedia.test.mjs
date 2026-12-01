/**
 * Supplement 5 — in-chat photo and video messages:
 * reply `photo` / `video` field parsing, library matching by hint with unlock rules, the live
 * /v1/chat-photo call and its silent degradation, the daily cap, mock-mode substitution, the
 * 「让她发张照片」chip, and the media bubble / player rendering (no badge, no download, no PiP).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseStoryResponse, toMediaRequest } from '../src/story/parser.js';
import { hintWords, scenesForHint, pickLibraryMedia, mockLivePhoto, withPhotoChip, wantsPhoto } from '../src/story/chatMedia.js';
import { normalizeLibrary, unlockContext } from '../src/story/media.js';
import { chatPhotoRequest } from '../src/net/http.js';
import { createChatPhotoService } from '../src/net/chatPhotos.js';
import { createBackend } from '../src/net/backend.js';
import { createMockBackend } from '../src/net/mockBackend.js';
import { buildTurnMessages } from '../src/story/promptBuilder.js';
import { sampleLibrary } from '../src/data/mediaSamples.js';
import { getHeroine } from '../src/data/heroines/index.js';
import { STORIES } from '../src/data/stories/index.js';
import { createMediaBubble, createVideoPlayer, VIDEO_PLAYER_ATTRS } from '../src/ui/components/mediaMessage.js';
import { createDialogBox } from '../src/ui/components/beatPlayer.js';
import { makeEngine, scriptedLLM, testConfig, fakeFetch, makeClock, installFakeDom, DAY } from './helpers.mjs';

const SU = getHeroine('su-tang');
const HID = SU.id;
const STORY = 'sugar-and-flowers';
const OPTS = { storyId: STORY };
const cfg = testConfig({ surprise: { chance: 0, cooldownTurns: 6 } });
const stages = cfg.affection.stages;
const CHIP = cfg.chatMedia.photoChip;
const P = (raw) => parseStoryResponse(raw, { heroineName: SU.name });

const LIB = normalizeLibrary({
  photos: [
    { id: 'su-cafe-locked', kind: 'photo', url: 'https://cdn.example.test/su/cafe.jpg', scene: 'flower_cafe', mood: 'happy', unlock: 'stage:3' },
    { id: 'su-sea-calm', kind: 'photo', url: 'https://cdn.example.test/su/sea-1.jpg', scene: 'seaside', mood: 'neutral', unlock: 'free' },
    { id: 'su-sea-happy', kind: 'photo', url: 'https://cdn.example.test/su/sea-2.jpg', scene: 'seaside', mood: 'happy', unlock: 'free' },
    { id: 'su-park-found', kind: 'photo', url: 'https://cdn.example.test/su/park.jpg', scene: 'park_day', mood: 'happy', unlock: 'gallery' },
    { id: 'su-rain-heart', kind: 'photo', url: 'https://cdn.example.test/su/rain.jpg', scene: 'rain_street', mood: 'shy', unlock: 'heart-event:h2' },
  ],
  videos: [{ id: 'su-v-home', kind: 'video', url: 'https://cdn.example.test/su/home.mp4', poster: 'https://cdn.example.test/su/home.jpg', scene: 'home_evening', mood: 'happy', unlock: 'free', title: '晚安' }],
});
const EMPTY = normalizeLibrary({ photos: [], videos: [] });

const reply = (extra = {}) => JSON.stringify({ narration: '她低头翻了翻手机。', dialogue: [{ who: SU.name, text: '等我一下。' }], affectionDelta: 0, sceneTag: 'flower_cafe', moodTag: 'happy', suggestions: ['好呀', '我等你'], ...extra });
const scripted = (extra) => scriptedLLM({ turn: typeof extra === 'function' ? extra : reply(extra), summary: '{}', seed: '{}' });
const live = (fetchImpl, over = {}) => createBackend(testConfig({ backend: { baseUrl: 'https://gw.example.com', token: 'gw-tok', ...over } }), { getPlayerId: () => 'player-7', fetchImpl });
const mediaBeats = (r) => r.beats.filter((b) => b.type === 'photo' || b.type === 'video');

function walk(node, out = []) {
  out.push(node);
  for (const c of node.children || []) walk(c, out);
  return out;
}

export default [
  // ---------- protocol parsing ----------
  ['photo field: valid library / live requests are parsed; source is case-insensitive, hint whitespace collapsed', () => {
    const base = '"narration":"n","dialogue":[{"who":"苏糖","text":"嗯"}]';
    assert.deepEqual(P(`{${base},"photo":{"source":"library","hint":"flower cafe"}}`).photo, { source: 'library', hint: 'flower cafe' });
    assert.deepEqual(P(`{${base},"photo":{"source":"LIVE","hint":"  selfie   by the window "}}`).photo, { source: 'live', hint: 'selfie by the window' });
    assert.deepEqual(P('```json\n{"narration":"n","photo":{"source":"live","hint":"sunset at the beach"}}\n```').photo, { source: 'live', hint: 'sunset at the beach' }, 'fenced');
    assert.deepEqual(P('{"narration":"n","photo":{"source":"library","hint":"park walk"').photo, { source: 'library', hint: 'park walk' }, 'truncated JSON repaired');
    assert.equal(P(`{${base}}`).photo, null, 'absent');
    assert.deepEqual(P(`{${base},"video":{"source":"library","hint":"home evening"}}`).video, { source: 'library', hint: 'home evening' });
    return P(`{${base},"photo":{"source":"live","hint":"selfie"}}`).photo;
  }],
  ['photo field: malformed values are ignored silently (never throws, never breaks the reply)', () => {
    const bad = [
      '"library"', '["library","x"]', '42', 'true', 'null', '{}',
      '{"source":"camera","hint":"x"}', '{"source":"library"}', '{"source":"live","hint":42}', '{"source":"live","hint":""}',
      '{"source":"live","hint":"   "}', `{"source":"live","hint":"${'a'.repeat(81)}"}`, '{"source":"live","hint":"花店的自拍"}', '{"source":"live","hint":"123 456"}', '{"hint":"cafe"}', '{"source":["live"],"hint":"cafe"}',
    ];
    for (const v of bad) {
      const r = P(`{"narration":"雨停了","dialogue":[{"who":"苏糖","text":"嗯"}],"photo":${v}}`);
      assert.equal(r.photo, null, v);
      assert.equal(r.narration, '雨停了', v);
      assert.equal(r.source, 'json', v);
    }
    assert.equal(P('{"narration":"n","video":{"source":"live","hint":"dance"}}').video, null, 'videos are library-only');
    assert.equal(P('plain prose, no JSON').photo, null);
    assert.equal(P('{"narration": "雨停了", "photo": {"source": "live" !!! }}}').photo, null, 'salvage path carries no photo');
    assert.equal(toMediaRequest(undefined), null);
    return bad.length;
  }],
  ['engine: a malformed photo field yields no media and no live request; the turn goes on normally', async () => {
    const { engine, save } = makeEngine({ cfg, llm: scripted({ photo: { source: 'library' } }), getMedia: () => LIB, chatPhotos: createChatPhotoService({ backend: createMockBackend() }) });
    engine.enter(save, HID, OPTS);
    const r = await engine.sendTurn(save, HID, '你在干嘛', OPTS);
    assert.ok(r.ok);
    assert.equal(r.photoRequest, null);
    assert.deepEqual(mediaBeats(r), []);
    assert.ok(r.beats.some((b) => b.type === 'line' && b.text === '等我一下。'));
    return r.beats.length;
  }],
  ['prompt: the reply protocol documents the optional photo field (and drops it when the feature is off)', () => {
    const { engine, save } = makeEngine({ cfg });
    const hs = engine.ensure(save, HID, OPTS);
    const sys = (c) => buildTurnMessages({ heroine: SU, hs, input: '你好', cfg: c, stageName: '初识' }).messages[0].content;
    assert.ok(sys(cfg).includes('photo（可选）'));
    assert.ok(sys(cfg).includes('"source":"live"') && sys(cfg).includes('"source":"library"'));
    assert.ok(!sys(testConfig({ chatMedia: { enabled: false } })).includes('photo（可选）'));
    return 'ok';
  }],

  // ---------- library matching ----------
  ['library matching: the hint names the scene, mood is preferred, unlock rules apply, no match = no photo', () => {
    const { engine, save } = makeEngine({ cfg });
    engine.ensure(save, HID, OPTS);
    const ctx = unlockContext(save, HID, stages);
    assert.deepEqual(hintWords('Selfie at the Flower-Cafe, smiling!'), ['flower', 'cafe', 'smiling']);
    assert.deepEqual(scenesForHint('walk on the beach by the sea', ['park_day', 'seaside', 'flower_cafe']), ['seaside', 'park_day'], 'ranked by matched words');
    assert.deepEqual(scenesForHint('walk on the beach', ['park_day', 'seaside'], 'seaside'), ['seaside', 'park_day'], 'tie: the current scene first');
    assert.equal(pickLibraryMedia(LIB, { hint: 'on the beach, waves', mood: 'happy', ctx }).id, 'su-sea-happy', 'mood match preferred');
    assert.equal(pickLibraryMedia(LIB, { hint: 'by the sea', mood: 'sad', ctx }).scene, 'seaside', 'no mood match: any of that scene');
    assert.equal(pickLibraryMedia(LIB, { hint: 'flower cafe counter', mood: 'happy', ctx }), null, 'stage:3 photo is locked at stage 0');
    assert.equal(pickLibraryMedia(LIB, { hint: 'rainy street', ctx }), null, 'heart-event photo locked until the event');
    assert.equal(pickLibraryMedia(LIB, { hint: 'walk in the park', ctx }).id, 'su-park-found', "'gallery' entries may appear (supplement-3 scene rule)");
    assert.equal(pickLibraryMedia(LIB, { hint: 'something nice', ctx }), null, 'hint names no scene');
    assert.equal(pickLibraryMedia(EMPTY, { hint: 'beach', ctx }), null);
    assert.equal(pickLibraryMedia(LIB, { hint: 'flower cafe', ctx: { ...ctx, stage: 3 } }).id, 'su-cafe-locked', 'unlocked at stage 3');
    return 'ok';
  }],
  ['engine library photo: sent only when unlocked; recorded on the turn, collected, shown again on resume', async () => {
    let photo = { source: 'library', hint: 'flower cafe' };
    const { engine, save } = makeEngine({ cfg, llm: scripted(() => reply({ photo })), getMedia: () => LIB });
    engine.enter(save, HID, OPTS);
    const r1 = await engine.sendTurn(save, HID, '想看看你', OPTS);
    assert.ok(r1.ok);
    assert.deepEqual(mediaBeats(r1), [], 'locked: no photo, the conversation continues');
    const hs = save.stories[STORY];
    hs.peakStage = 3; // reached stage 3 before (unlock rules use the best stage reached)
    const r2 = await engine.sendTurn(save, HID, '想看看你', OPTS);
    const [b] = mediaBeats(r2);
    assert.equal(b.type, 'photo');
    assert.equal(b.who, '@heroine');
    assert.deepEqual(b.entry, { id: 'su-cafe-locked', url: 'https://cdn.example.test/su/cafe.jpg', kind: 'photo', scene: 'flower_cafe', mood: 'happy', poster: null, title: '', source: 'library' });
    assert.equal(r2.beats[r2.beats.length - 1], b, 'after her lines, like a chat message');
    assert.deepEqual(hs.turns[hs.turns.length - 1].media, [b.entry]);
    assert.equal(hs.lastPhotoTurn, hs.stats.totalTurns);
    photo = { source: 'library', hint: 'park picnic' };
    const r3 = await engine.sendTurn(save, HID, '还有吗', OPTS);
    assert.equal(mediaBeats(r3)[0].entry.id, 'su-park-found');
    assert.ok(save.media[HID].seen.includes('su-park-found'), "a 'gallery' photo sent in chat is collected");
    // resume replays her last reply including the photo
    const save2 = structuredClone(save);
    const { engine: e2 } = makeEngine({ cfg, getMedia: () => LIB });
    const resumed = e2.enter(save2, HID, OPTS);
    assert.equal(resumed.kind, 'resume');
    assert.equal(resumed.beats.filter((x) => x.type === 'photo')[0].entry.id, 'su-park-found');
    return [r2.beats.length, r3.beats.length];
  }],

  // ---------- live photos ----------
  ['live request: POST {gateway}/v1/chat-photo with gateway auth + X-Player-Id and { heroineId, hint, sceneTag }', async () => {
    const req = chatPhotoRequest({ baseUrl: 'https://gw.example.com/v1/', token: 't', playerId: 'p', heroineId: HID, hint: 'selfie', sceneTag: '' });
    assert.equal(req.url, 'https://gw.example.com/v1/chat-photo');
    assert.deepEqual(req.body, { heroineId: HID, hint: 'selfie', sceneTag: '' });
    const f = fakeFetch(() => ({ status: 200, body: { url: 'https://img.example.com/p/1.jpg', remaining: 4 } }));
    const backend = live(f);
    const r = await backend.fetchChatPhoto({ heroineId: HID, hint: 'selfie at the flower cafe', sceneTag: 'flower_cafe' });
    assert.deepEqual(r, { ok: true, status: 200, url: 'https://img.example.com/p/1.jpg', remaining: 4 });
    assert.deepEqual(f.calls[0], { url: 'https://gw.example.com/v1/chat-photo', method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Player-Id': 'player-7', Authorization: 'Bearer gw-tok' }, body: { heroineId: HID, hint: 'selfie at the flower cafe', sceneTag: 'flower_cafe' } });
    return f.calls[0].url;
  }],
  ['live photo end to end: the turn returns a photoRequest (text first), deliverPhoto renders the URL and records it', async () => {
    const f = fakeFetch(() => ({ status: 200, body: { url: 'https://img.example.com/p/9.jpg', remaining: 2 } }));
    const chatPhotos = createChatPhotoService({ backend: live(f) });
    const { engine, save } = makeEngine({ cfg, llm: scripted({ photo: { source: 'live', hint: 'selfie with flowers' } }), getMedia: () => LIB, chatPhotos });
    engine.enter(save, HID, OPTS);
    const r = await engine.sendTurn(save, HID, '发张照片给我', OPTS);
    assert.ok(r.ok);
    assert.equal(f.calls.length, 0, 'the turn does not wait for image generation');
    assert.deepEqual(mediaBeats(r), []);
    assert.deepEqual({ ...r.photoRequest, ts: 0 }, { heroineId: HID, storyId: STORY, hint: 'selfie with flowers', sceneTag: 'flower_cafe', mood: 'happy', ts: 0 });
    const beat = await engine.deliverPhoto(save, HID, r.photoRequest);
    assert.equal(beat.type, 'photo');
    assert.equal(beat.entry.url, 'https://img.example.com/p/9.jpg');
    assert.equal(beat.entry.source, 'live');
    assert.deepEqual(f.calls[0].body, { heroineId: HID, hint: 'selfie with flowers', sceneTag: 'flower_cafe' });
    const hs = save.stories[STORY];
    assert.deepEqual(hs.turns.find((t) => t.ts === r.photoRequest.ts && t.role === 'heroine').media, [beat.entry]);
    assert.equal(chatPhotos.remaining, 2);
    return beat.entry.url;
  }],
  ['live degradation: 429, 500, 404, null / non-https URL, bad JSON and network errors -> no photo, conversation continues', async () => {
    const cases = [
      ['429 daily_cap', () => ({ status: 429, body: { error: 'daily_cap' } })],
      ['429 other', () => ({ status: 429, body: { error: 'slow_down' } })],
      ['500', () => ({ status: 500, body: { error: 'internal' } })],
      ['404', () => ({ status: 404 })],
      ['null url', () => ({ status: 200, body: { url: null, remaining: 3 } })],
      ['no body', () => ({ status: 200 })],
      ['http url', () => ({ status: 200, body: { url: 'http://img.example.com/x.jpg', remaining: 3 } })],
      ['bad json', () => ({ status: 200, body: '<html>oops' })],
      ['network', () => new TypeError('Failed to fetch')],
    ];
    const out = {};
    for (const [name, handler] of cases) {
      const f = fakeFetch(handler);
      const chatPhotos = createChatPhotoService({ backend: live(f) });
      const { engine, save } = makeEngine({ cfg, llm: scripted({ photo: { source: 'live', hint: 'selfie' } }), getMedia: () => LIB, chatPhotos });
      engine.enter(save, HID, OPTS);
      const r = await engine.sendTurn(save, HID, '拍一张给我看', OPTS);
      assert.ok(r.ok, name);
      assert.equal(await engine.deliverPhoto(save, HID, r.photoRequest), null, name);
      assert.equal(f.calls.length, 1, name);
      assert.equal(save.stories[STORY].turns.some((t) => t.media), false, name);
      const next = await engine.sendTurn(save, HID, '没关系', OPTS);
      assert.ok(next.ok && next.beats.length, `${name}: next turn`);
      out[name] = chatPhotos.capped();
    }
    assert.deepEqual(out, { '429 daily_cap': true, '429 other': false, 500: false, 404: false, 'null url': false, 'no body': false, 'http url': false, 'bad json': false, network: false });
    // the deliverPhoto guard itself: no request / no service
    const { engine, save } = makeEngine({ cfg });
    assert.equal(await engine.deliverPhoto(save, HID, null), null);
    assert.equal(await engine.deliverPhoto(save, HID, { hint: 'x', ts: 1 }), null);
    return out;
  }],
  ['daily cap: after 429 daily_cap no live request is sent (or offered) for the rest of the day; the next day it resumes', async () => {
    const clock = makeClock();
    let mode = 'cap';
    const f = fakeFetch(() => (mode === 'cap' ? { status: 429, body: { error: 'daily_cap' } } : { status: 200, body: { url: 'https://img.example.com/d2.jpg', remaining: mode === 'last' ? 0 : 5 } }));
    const chatPhotos = createChatPhotoService({ backend: live(f), now: clock });
    const { engine, save } = makeEngine({ cfg, now: clock, llm: scripted({ photo: { source: 'live', hint: 'selfie' } }), getMedia: () => LIB, chatPhotos });
    engine.enter(save, HID, OPTS);
    const r1 = await engine.sendTurn(save, HID, '发张自拍', OPTS);
    assert.equal(await engine.deliverPhoto(save, HID, r1.photoRequest), null);
    assert.equal(chatPhotos.capped(), true);
    assert.equal(chatPhotos.remaining, 0);
    const r2 = await engine.sendTurn(save, HID, '再发一张', OPTS);
    assert.ok(r2.ok);
    assert.equal(r2.photoRequest, null, 'capped: the turn asks for nothing');
    assert.equal(await chatPhotos.fetchLive({ heroineId: HID, hint: 'selfie' }), null);
    assert.equal(f.calls.length, 1, 'no further gateway call today');
    clock.advance(DAY);
    mode = 'last';
    assert.equal(chatPhotos.capped(), false, 'a new local day lifts the cap');
    const r3 = await engine.sendTurn(save, HID, '今天呢', OPTS);
    const beat = await engine.deliverPhoto(save, HID, r3.photoRequest);
    assert.equal(beat.entry.url, 'https://img.example.com/d2.jpg');
    assert.equal(chatPhotos.capped(), true, 'remaining 0 caps the day too');
    assert.equal(await chatPhotos.fetchLive({ heroineId: HID, hint: 'selfie' }), null);
    assert.equal(f.calls.length, 2);
    return chatPhotos.requests;
  }],

  // ---------- mock mode ----------
  ['mock mode: a live request is answered with one of her library photos (no gateway), else her portrait', async () => {
    const backend = createMockBackend();
    const chatPhotos = createChatPhotoService({ backend });
    assert.equal(chatPhotos.mode, 'mock');
    const sample = normalizeLibrary(sampleLibrary(SU, STORIES));
    const { engine, save } = makeEngine({ cfg, getMedia: () => sample, chatPhotos }); // mock LLM
    engine.enter(save, HID, OPTS);
    const r = await engine.sendTurn(save, HID, CHIP, OPTS);
    assert.ok(r.ok);
    assert.equal(r.photoRequest.hint, 'selfie at the flower cafe', 'the mock responder answers photo intent with a live photo field');
    assert.ok(r.beats.some((b) => b.type === 'line' && b.text.includes('刚拍的')));
    const beat = await engine.deliverPhoto(save, HID, r.photoRequest);
    assert.equal(beat.entry.url, 'assets/scenes/flower_cafe.webp');
    assert.equal(beat.entry.source, 'live');
    assert.ok(backend.log.includes('chatPhoto'));
    // unlock rules hold for the substitute; with nothing available -> the portrait placeholder
    const ctx = unlockContext(save, HID, stages);
    const sub = mockLivePhoto(LIB, { hint: 'flower cafe', sceneTag: 'flower_cafe', ctx, seed: 's' });
    assert.ok(['su-sea-calm', 'su-sea-happy', 'su-park-found'].includes(sub.id), 'locked cafe photo skipped, any available photo instead');
    const { engine: e2, save: s2 } = makeEngine({ cfg, getMedia: () => EMPTY, chatPhotos });
    e2.enter(s2, HID, OPTS);
    const r2 = await e2.sendTurn(s2, HID, '发张照片吧', OPTS);
    assert.equal((await e2.deliverPhoto(s2, HID, r2.photoRequest)).entry.url, SU.portrait);
    backend.setOffline(true);
    const r3 = await e2.sendTurn(s2, HID, '再拍一张', OPTS);
    assert.equal(await e2.deliverPhoto(s2, HID, r3.photoRequest), null, 'mock outage: silent');
    return beat.entry.url;
  }],
  ['chip「让她发张照片」: offered on schedule with 2-3 suggestions, sent as an ordinary turn (spends a turn), answered with a photo', async () => {
    const cm = cfg.chatMedia;
    const W = (list, totalTurns, extra = {}) => withPhotoChip(list, { totalTurns, cm, ...extra });
    assert.deepEqual(W(['a', 'b', 'c'], 3), ['a', 'b', CHIP]);
    assert.deepEqual(W(['a', 'b'], 3), ['a', 'b', CHIP]);
    assert.deepEqual(W(['a'], 3), ['a'], 'never makes a 1-chip set');
    assert.deepEqual(W([], 3), []);
    assert.deepEqual(W(['a', 'b'], 2), ['a', 'b']);
    assert.deepEqual(W(['a', 'b'], 4), ['a', 'b']);
    assert.deepEqual(W(['a', 'b'], 8), ['a', 'b', CHIP]);
    assert.deepEqual(W(['a', 'b'], 8, { lastPhotoTurn: 6 }), ['a', 'b'], 'not right after a photo');
    assert.deepEqual(W(['a', 'b'], 8, { input: '给我发张照片' }), ['a', 'b'], 'not right after asking');
    assert.deepEqual(withPhotoChip(['a', 'b'], { totalTurns: 3, cm: { ...cm, enabled: false } }), ['a', 'b']);
    assert.ok(wantsPhoto(CHIP) && wantsPhoto('send me a selfie') && !wantsPhoto('今天天气不错'));
    // end to end in mock mode
    const chatPhotos = createChatPhotoService({ backend: createMockBackend() });
    const sample = normalizeLibrary(sampleLibrary(SU, STORIES));
    const { engine, save } = makeEngine({ cfg, getMedia: () => sample, chatPhotos });
    engine.enter(save, HID, OPTS);
    // a heart event / tension scene may block free chat: answer it like the player would
    const turn = async (t) => {
      for (let p = engine.pendingChoice(save, HID, OPTS); p; p = engine.pendingChoice(save, HID, OPTS)) await engine.choose(save, HID, p.options[0].id, OPTS);
      return engine.sendTurn(save, HID, t, OPTS);
    };
    let offered = null;
    for (const t of ['你好', '今天店里忙吗', '这束花真好看', '你喜欢什么花？', '我们去走走吧', '（递给她一杯热茶）', '谢谢你', '晚上吃什么', '今天天气真好', '我们聊聊天吧', '你累不累', '明天见']) {
      const r = await turn(t);
      assert.ok(r.suggestions.length <= 3);
      if (r.suggestions.includes(CHIP)) {
        offered = r;
        break;
      }
    }
    assert.ok(offered, 'the chip was offered');
    const before = offered.balance;
    for (let p = engine.pendingChoice(save, HID, OPTS); p; p = engine.pendingChoice(save, HID, OPTS)) await engine.choose(save, HID, p.options[0].id, OPTS);
    const r = await engine.sendTurn(save, HID, CHIP, OPTS);
    assert.ok(r.ok);
    assert.equal(r.balance, before - cfg.economy.costPerMessage, 'the chip is a normal turn');
    assert.equal(save.stories[STORY].turns.filter((t) => t.role === 'player').pop().text, CHIP);
    assert.ok(!r.suggestions.includes(CHIP));
    assert.equal((await engine.deliverPhoto(save, HID, r.photoRequest)).type, 'photo');
    return save.stories[STORY].stats.totalTurns;
  }],

  // ---------- video + rendering + compliance ----------
  ['video messages: library videos[] become video beats; the bubble and player have no download / PiP / badge', async () => {
    const { engine, save } = makeEngine({ cfg, llm: scripted({ video: { source: 'library', hint: 'cozy evening at home' } }), getMedia: () => LIB });
    engine.enter(save, HID, OPTS);
    const r = await engine.sendTurn(save, HID, '晚上在干嘛', OPTS);
    const [vb] = mediaBeats(r);
    assert.equal(vb.type, 'video');
    assert.equal(vb.entry.url, 'https://cdn.example.test/su/home.mp4');
    assert.equal(vb.entry.poster, 'https://cdn.example.test/su/home.jpg');
    const uninstall = installFakeDom();
    try {
      const opened = [];
      const bubble = createMediaBubble(vb.entry, { onOpen: (e) => opened.push(e.id) });
      assert.equal(bubble.tagName, 'BUTTON');
      assert.ok(bubble.classList.contains('chat-media') && bubble.classList.contains('video'));
      const img = walk(bubble).find((n) => n.tagName === 'IMG');
      assert.equal(img.getAttribute('src'), vb.entry.poster);
      assert.equal(img.getAttribute('draggable'), 'false');
      assert.ok(walk(bubble).some((n) => n.classList?.contains('cm-play')));
      bubble.click();
      assert.deepEqual(opened, ['su-v-home'], 'tap opens the viewer');
      const player = createVideoPlayer(vb.entry);
      assert.equal(player.tagName, 'VIDEO');
      assert.equal(player.getAttribute('src'), vb.entry.url);
      assert.match(player.getAttribute('controlslist'), /nodownload/);
      assert.equal(player.getAttribute('disablepictureinpicture'), '');
      assert.equal(player.getAttribute('autoplay'), null, 'inline player never autoplays');
      assert.deepEqual(VIDEO_PLAYER_ATTRS, { controls: true, playsinline: true, controlslist: 'nodownload noremoteplayback', disablepictureinpicture: true });
      const photo = createMediaBubble({ id: 'p', url: 'https://img.example.com/a.jpg', kind: 'photo', scene: 'seaside' });
      for (const node of [...walk(bubble), ...walk(player), ...walk(photo)]) {
        assert.notEqual(node.tagName, 'A', 'no links / download anchors');
        assert.equal(node.getAttribute?.('download') ?? null, null);
      }
      for (const n of [bubble, photo]) assert.ok(!/AI|生成/.test(n.textContent) && !walk(n).some((x) => /badge|ai-note/.test(x.className || '')), 'no on-image badge');
      // the dialog renders the video beat as a bubble in place of text
      const dialog = createDialogBox({ aiLabel: cfg.compliance.aiLabel, onOpenMedia: (e) => opened.push(e.kind) });
      await dialog.play([vb], SU, { msPerChar: 0, holdLast: true });
      const shown = dialog.root.children.find((c) => c.classList.contains('text')).children[0];
      assert.ok(shown.classList.contains('video'));
      shown.click();
      assert.deepEqual(opened, ['su-v-home', 'video']);
      return opened;
    } finally {
      uninstall();
    }
  }],
  ['dialog box: a photo beat renders a bubble with her nameplate; tapping it opens the viewer without advancing', async () => {
    const uninstall = installFakeDom();
    try {
      const opened = [];
      const dialog = createDialogBox({ aiLabel: cfg.compliance.aiLabel, onOpenMedia: (e) => opened.push(e.url) });
      const entry = { id: null, url: 'https://img.example.com/live.jpg', kind: 'photo', scene: 'flower_cafe', source: 'live' };
      await dialog.play([{ type: 'photo', who: '@heroine', entry }], SU, { msPerChar: 0, holdLast: true });
      const [nameplate, aiNote] = dialog.root.children;
      assert.equal(nameplate.textContent, SU.name);
      assert.equal(aiNote.textContent, cfg.compliance.aiLabel, 'page-level AI label unchanged');
      const text = dialog.root.children.find((c) => c.classList.contains('text'));
      assert.ok(text.classList.contains('media'));
      const bubble = text.children[0];
      assert.ok(bubble.classList.contains('photo'));
      let stopped = false;
      for (const fn of bubble.listeners.click) fn({ type: 'click', target: bubble, stopPropagation: () => (stopped = true) });
      assert.deepEqual(opened, [entry.url]);
      assert.equal(stopped, true, 'the bubble tap does not reach the dialog (no advance)');
      // media beats without a URL are skipped, never rendered empty
      await dialog.play([{ type: 'photo', who: '@heroine', entry: { url: '' } }, { type: 'narration', text: '风停了。' }], SU, { msPerChar: 0, holdLast: true });
      assert.ok(!dialog.root.children.find((c) => c.classList.contains('text')).classList.contains('media'));
      return opened.length;
    } finally {
      uninstall();
    }
  }],
  ['compliance: chat media use the media library player settings, no download / export entry, AI labelling unchanged', () => {
    const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
    const gallery = read('ui/screens/gallery.js');
    assert.ok(gallery.includes("controlslist: '" + VIDEO_PLAYER_ATTRS.controlslist + "'") && gallery.includes('disablepictureinpicture: true'), 'chat media player = media library player settings');
    assert.ok(read('ui/components/mediaViewer.js').includes('createVideoPlayer'));
    for (const f of ['ui/components/mediaMessage.js', 'ui/components/mediaViewer.js', 'ui/screens/story.js', 'ui/components/beatPlayer.js']) {
      const src = read(f);
      assert.ok(!/download\s*[:=]|'download'|\.download\b|createObjectURL|requestPictureInPicture|toDataURL|navigator\.share/.test(src), f);
    }
    assert.equal(cfg.compliance.aiLabel, 'AI 生成内容');
    assert.ok(cfg.compliance.storeDeclaration.includes('图像'));
    return 'ok';
  }],
];
