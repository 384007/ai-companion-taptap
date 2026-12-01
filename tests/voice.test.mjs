/**
 * Supplement 4 — heroine voice messages（语音条）:
 * spoken-text extraction, the /v1/tts request, silent degradation, the session cache, the
 * 「语音自动播放」 setting, voice-worthy flags from the engine, single playback and the voice UI.
 */
import assert from 'node:assert/strict';
import { extractSpokenText, spokenTextForBeat, estimateSeconds, stripMarkup, flagVoiceLines, VOICE_MAX_CHARS } from '../src/voice/spoken.js';
import { createVoiceService, voiceAutoplayOn } from '../src/voice/service.js';
import { createVoicePlayer } from '../src/voice/player.js';
import { ttsRequest } from '../src/net/http.js';
import { createHttpBackend } from '../src/net/httpBackend.js';
import { createMockBackend } from '../src/net/mockBackend.js';
import { createBackend } from '../src/net/backend.js';
import { createSaveSystem, createMemoryStorage } from '../src/core/save.js';
import { SAVE_VERSION, MIGRATIONS, createDefaultSave } from '../src/core/schema.js';
import { buildConfig } from '../src/config.js';
import { makeEngine, scriptedLLM, makeClock, installFakeDom, DAY } from './helpers.mjs';
import { HEROINES } from '../src/data/heroines/index.js';
import { STORIES } from '../src/data/stories/index.js';

const H = HEROINES[0];
const hid = H.id;

/** fetch stub for binary responses: handler(url, init) -> { status, type } | Error. */
function audioFetch(handler) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, method: init.method, headers: init.headers, body: init.body ? JSON.parse(init.body) : undefined });
    const r = await handler(url, init);
    if (r instanceof Error) throw r;
    const status = r.status ?? 200;
    const type = r.type ?? 'audio/mpeg';
    return { status, ok: status < 400, headers: { get: (k) => (k.toLowerCase() === 'content-type' ? type : null) }, blob: async () => ({ type, size: 1024 }) };
  };
  fn.calls = calls;
  return fn;
}

const liveBackend = (fetchImpl) => createHttpBackend({ baseUrl: 'https://gw.example.com', token: 'tok-1', getPlayerId: () => 'player-1', fetchImpl, timeoutMs: 1000 });
let urlSeq = 0;
const fakeUrl = () => `blob:voice-${++urlSeq}`;

/** Minimal Audio + speechSynthesis fakes. */
function fakeAudioFactory(log) {
  return () => {
    const a = { src: '', paused: true, duration: NaN, play: async () => ((a.paused = false), log.push(`play ${a.src}`)), pause: () => ((a.paused = true), log.push(`pause ${a.src}`)) };
    log.audios = [...(log.audios || []), a];
    return a;
  };
}
function fakeSpeech(log) {
  class Utterance {
    constructor(text) {
      this.text = text;
    }
  }
  const speech = { getVoices: () => [{ lang: 'en-US', name: 'en' }, { lang: 'zh-CN', name: 'zh' }], speak: (u) => log.push(`speak ${u.text} ${u.lang} ${u.voice?.name}`), cancel: () => log.push('cancel'), pause: () => log.push('spause'), resume: () => log.push('sresume') };
  return { speech, Utterance };
}

export default [
  // ---------- spoken-text extraction ----------
  ['spoken text: quoted dialogue is picked in order, narration is skipped', () => {
    const msg = '她把伞往你那边偏了偏。「雨大了，你别淋着。」她顿了顿，又低声说：“明天……还来吗？”窗外的雨没有停。';
    const t = extractSpokenText(msg);
    assert.equal(t, '雨大了，你别淋着。 明天……还来吗？');
    assert.ok(!t.includes('窗外') && !t.includes('伞'));
    return t;
  }],
  ['spoken text: without quotes, the first two sentences are used', () => {
    const t = extractSpokenText('我刚到。你等很久了吗？今天风好大！我们走吧。');
    assert.equal(t, '我刚到。你等很久了吗？');
    assert.equal(extractSpokenText('只有一句话没有标点'), '只有一句话没有标点');
    return t;
  }],
  ['spoken text: status headers, markdown and asterisks are stripped', () => {
    const msg = '[3月2日 周一 · 05:40 · 晴 · 花市]\n【状态】心情不错\n## 第二幕\n**她**笑了：「*真的*吗？`好`呀。」';
    assert.equal(extractSpokenText(msg), '真的吗？好呀。');
    assert.equal(extractSpokenText('[第3天 · 夜 · 雨]\n**你来了。**今天很冷。后来呢。'), '你来了。今天很冷。');
    assert.equal(stripMarkup('> - [看这里](https://x.y) ~~旧~~'), '看这里 旧');
    return extractSpokenText(msg);
  }],
  ['spoken text: capped at 300 characters; empty / punctuation-only -> null', () => {
    const long = `「${'很'.repeat(400)}」`;
    assert.equal(Array.from(extractSpokenText(long)).length, VOICE_MAX_CHARS);
    assert.equal(Array.from(extractSpokenText('啊'.repeat(500), { wholeIsDialogue: true })).length, 300);
    for (const empty of ['', '   ', null, undefined, '[3月2日 · 晴]', '**', '「」', '……', '（她没有说话）']) assert.equal(extractSpokenText(empty), null, JSON.stringify(empty));
    return VOICE_MAX_CHARS;
  }],
  ['spoken text per beat: her lines only; narration, other speakers and the player get none', () => {
    assert.equal(spokenTextForBeat({ type: 'line', who: '@heroine', text: '（笑）我等你很久了。今天去哪？还是老地方吧。' }, H), '我等你很久了。今天去哪？还是老地方吧。', 'a whole line is her dialogue');
    assert.equal(spokenTextForBeat({ type: 'line', who: H.name, text: '嗯。' }, H), '嗯。');
    assert.equal(spokenTextForBeat({ type: 'narration', text: '「你好。」她说。' }, H), null);
    assert.equal(spokenTextForBeat({ type: 'line', who: '店员', text: '欢迎光临。' }, H), null);
    assert.equal(spokenTextForBeat({ type: 'scene', sceneTag: 'x' }, H), null);
    assert.equal(estimateSeconds('我等你很久了。今天去哪？'), 3);
    assert.equal(estimateSeconds(''), 1);
    return 'ok';
  }],

  // ---------- request builder ----------
  ['tts request: POST {base}/v1/tts, Bearer + X-Player-Id, JSON { heroineId, text }', async () => {
    const req = ttsRequest({ baseUrl: 'https://gw.example.com/v1/', token: 'tok-1', playerId: 'player-1', heroineId: hid, text: '你来了。' });
    assert.equal(req.url, 'https://gw.example.com/v1/tts');
    assert.equal(req.method, 'POST');
    assert.equal(req.headers.Authorization, 'Bearer tok-1');
    assert.equal(req.headers['X-Player-Id'], 'player-1');
    assert.equal(req.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(req.body), { heroineId: hid, text: '你来了。' });
    // through the live backend built from config: llm.baseUrl + the chat auth (llm.apiKey)
    const f = audioFetch(() => ({ status: 200 }));
    const cfg = buildConfig({ llm: { baseUrl: 'https://llm.example.com', apiKey: 'chat-key', models: ['m'] }, backend: { baseUrl: 'https://api.example.com' } });
    const b = createBackend(cfg, { getPlayerId: () => 'p-9', fetchImpl: f });
    const r = await b.fetchVoice(hid, '早。');
    assert.equal(r.type, 'audio/mpeg');
    assert.deepEqual(f.calls[0], { url: 'https://llm.example.com/v1/tts', method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Player-Id': 'p-9', Authorization: 'Bearer chat-key', Accept: 'audio/mpeg' }, body: { heroineId: hid, text: '早。' } });
    return f.calls[0].url;
  }],

  // ---------- degradation ----------
  ['degradation: 502, 401, non-audio and network failures resolve to null and mark the line unavailable', async () => {
    const out = {};
    for (const [name, handler] of [['502', () => ({ status: 502, type: 'application/json' })], ['401', () => ({ status: 401 })], ['html', () => ({ status: 200, type: 'text/html' })], ['network', () => new TypeError('Failed to fetch')]]) {
      const svc = createVoiceService({ backend: liveBackend(audioFetch(handler)), toAudioUrl: fakeUrl });
      const msg = { heroineId: hid, spoken: '你来了。' };
      const clip = await svc.loadFor(msg);
      assert.equal(clip, null, name);
      assert.equal(msg.voiceState, 'unavailable', name);
      assert.equal(svc.isUnavailable(hid, '你来了。'), true, name);
      out[name] = msg.voiceState;
    }
    // mock backend offline, and the player fed a clip that never arrives: nothing throws
    const mock = createMockBackend();
    mock.setOffline(true);
    const svc = createVoiceService({ backend: mock, hasSpeech: () => true });
    assert.equal(await svc.fetchVoice(hid, '在吗？'), null);
    const states = [];
    await createVoicePlayer({ service: svc, createAudio: () => null }).play({ heroineId: hid, text: '在吗？', onState: (s) => states.push(s) });
    assert.deepEqual(states, ['loading', 'unavailable']);
    return out;
  }],
  ['live success: an object URL for the MP3; mock: speechSynthesis; no playback path -> voice UI hidden', async () => {
    const live = createVoiceService({ backend: liveBackend(audioFetch(() => ({ status: 200 }))), toAudioUrl: () => 'blob:mp3' });
    assert.deepEqual(await live.fetchVoice(hid, '早。'), { kind: 'audio', url: 'blob:mp3', heroineId: hid, text: '早。' });
    assert.equal(live.available, true);
    const mock = createVoiceService({ backend: createMockBackend(), hasSpeech: () => true, cfg: { voice: { lang: 'zh-CN', speechRate: 1 } } });
    assert.equal((await mock.fetchVoice(hid, '早。')).kind, 'speech');
    const mute = createVoiceService({ backend: createMockBackend(), hasSpeech: () => false });
    assert.equal(mute.available, false);
    assert.equal(await mute.fetchVoice(hid, '早。'), null);
    const undo = installFakeDom();
    try {
      const { createDialogVoice } = await import('../src/ui/components/voiceBar.js');
      const player = createVoicePlayer({ service: mute });
      const dv = createDialogVoice({ player, service: mute, heroineId: hid });
      assert.equal(dv.attach({ type: 'line', who: '@heroine', text: '早。', voice: true }, H), null);
    } finally {
      undo();
    }
    return 'ok';
  }],

  // ---------- session cache ----------
  ['session cache: the same (heroineId, text) is fetched once; another line or heroine is a new request', async () => {
    const f = audioFetch(() => ({ status: 200 }));
    const svc = createVoiceService({ backend: liveBackend(f), toAudioUrl: fakeUrl });
    const [a, b] = await Promise.all([svc.fetchVoice(hid, '你来了。'), svc.fetchVoice(hid, '你来了。')]);
    const c = await svc.fetchVoice(hid, '你来了。');
    assert.equal(f.calls.length, 1);
    assert.ok(a === b && b === c);
    await svc.fetchVoice(hid, '你又来了。');
    await svc.fetchVoice(HEROINES[1].id, '你来了。');
    assert.equal(f.calls.length, 3);
    // failures are cached as well: a 502 line is not re-requested on every tap
    const g = audioFetch(() => ({ status: 502 }));
    const bad = createVoiceService({ backend: liveBackend(g), toAudioUrl: fakeUrl });
    await bad.fetchVoice(hid, '嗯。');
    await bad.fetchVoice(hid, '嗯。');
    assert.equal(g.calls.length, 1);
    return [f.calls.length, svc.requests, g.calls.length];
  }],

  // ---------- setting ----------
  ['「语音自动播放」 defaults to OFF and persists with the settings store', () => {
    assert.equal(createDefaultSave(0).settings.voiceAutoplay, false);
    assert.equal(voiceAutoplayOn(createDefaultSave(0).settings), false);
    assert.equal(voiceAutoplayOn({ textSpeed: 'normal' }), false, 'saves from before the setting are OFF');
    const storage = createMemoryStorage();
    const mk = () => createSaveSystem({ storage, key: 'voice.save', version: SAVE_VERSION, migrations: MIGRATIONS, createDefault: () => createDefaultSave(0) });
    const save = mk().load();
    assert.equal(voiceAutoplayOn(save.settings), false);
    save.settings.voiceAutoplay = true;
    mk().write(save);
    const again = mk().load();
    assert.equal(voiceAutoplayOn(again.settings), true);
    return again.settings;
  }],

  // ---------- voice-worthy flags (engine) ----------
  ['engine flags: prologue closing line, opening, daily greeting and heart-event lines carry voice: true', async () => {
    const out = {};
    const story = STORIES[0];
    const env = makeEngine();
    const pro = env.engine.enter(env.save, story.heroineId, { storyId: story.id });
    const voiced = pro.beats.filter((b) => b.voice);
    assert.equal(voiced.length, 1);
    assert.equal(voiced[0], pro.beats.filter((b) => b.type === 'line' && b.who === '@heroine').at(-1), 'the closing heroine line');
    out.prologue = voiced[0].text;
    // character mode: opening, then the next day's greeting
    const now = makeClock();
    const c = makeEngine({ now });
    const op = c.engine.enter(c.save, hid);
    assert.equal(op.kind, 'opening');
    assert.equal(op.beats.filter((b) => b.voice).length, 1);
    assert.ok(!H.opening.beats.some((b) => b.voice), 'heroine data is not mutated');
    now.advance(DAY);
    const gr = c.engine.enter(c.save, hid);
    assert.equal(gr.kind, 'greeting');
    assert.deepEqual(gr.beats.filter((b) => b.voice).map((b) => b.type), ['line']);
    // heart event: every heroine line of the scene; narration is never flagged
    const llm = scriptedLLM({ turn: JSON.stringify({ narration: 'n', dialogue: [{ who: H.name, text: '好啊。' }], affectionDelta: 5 }), summary: '{}', seed: '{}' });
    const e = makeEngine({ llm });
    const hs = e.engine.ensure(e.save, hid);
    hs.affection = 19;
    const r1 = await e.engine.sendTurn(e.save, hid, '今天一起去走走吧');
    assert.equal(r1.heartEvents.length, 1);
    const ev = r1.heartEvents[0];
    assert.ok(ev.beats.filter((b) => b.type === 'line' && b.who === '@heroine').every((b) => b.voice));
    assert.ok(ev.beats.filter((b) => b.type === 'narration').every((b) => !b.voice));
    assert.ok(!r1.beats.some((b) => b.voice), 'the reply that crossed the stage is not the one after it');
    out.heart = ev.beats.filter((b) => b.voice).length;
    return out;
  }],
  ['engine flags: the first heroine reply after a stage-up is voiced once, later replies are not', async () => {
    const llm = scriptedLLM({ turn: JSON.stringify({ narration: '她想了想。', dialogue: [{ who: H.name, text: '好啊。' }, { who: H.name, text: '走吧。' }], affectionDelta: 5 }), summary: '{}', seed: '{}' });
    const e = makeEngine({ llm });
    const hs = e.engine.ensure(e.save, hid);
    hs.affection = 19;
    await e.engine.sendTurn(e.save, hid, '今天一起去走走吧');
    assert.equal(hs.voiceCue, true);
    const r2 = await e.engine.sendTurn(e.save, hid, '那我们出发吧');
    assert.deepEqual(r2.beats.map((b) => Boolean(b.voice)), [false, true, false]);
    assert.equal(hs.voiceCue, undefined);
    const r3 = await e.engine.sendTurn(e.save, hid, '慢慢走就好');
    assert.ok(!r3.beats.some((b) => b.voice));
    // narration-only reply keeps the cue for the next real line
    const { beats, marked } = flagVoiceLines([{ type: 'narration', text: '风。' }], H, 'first');
    assert.equal(marked, 0);
    assert.ok(!beats[0].voice);
    return r2.beats.map((b) => Boolean(b.voice));
  }],

  // ---------- playback ----------
  ['player: one voice at a time, tap toggles pause / resume, stop() ends playback', async () => {
    const log = [];
    const svc = createVoiceService({ backend: liveBackend(audioFetch(() => ({ status: 200 }))), toAudioUrl: (b) => `blob:${log.length}` });
    const player = createVoicePlayer({ service: svc, createAudio: fakeAudioFactory(log) });
    const sa = [];
    const sb = [];
    const A = { heroineId: hid, text: '第一句。', onState: (s) => sa.push(s) };
    const B = { heroineId: hid, text: '第二句。', onState: (s) => sb.push(s) };
    await player.play(A);
    await Promise.resolve();
    await player.toggle(A);
    await player.toggle(A);
    await player.play(B);
    assert.deepEqual(sa, ['loading', 'playing', 'paused', 'playing', 'idle']);
    assert.deepEqual(sb, ['loading', 'playing']);
    assert.equal(log.audios[0].paused, true, 'A stopped when B started');
    player.stop();
    assert.equal(player.state, 'idle');
    assert.equal(sb.at(-1), 'idle');
    // metadata duration replaces the estimate
    const sc = [];
    await player.play({ heroineId: hid, text: '第三句。', onState: (s, i) => sc.push(s === 'duration' ? `duration:${i.seconds}` : s) });
    const a = log.audios.at(-1);
    a.duration = 2.6;
    a.onloadedmetadata();
    a.onended();
    assert.deepEqual(sc, ['loading', 'playing', 'duration:3', 'idle']);
    // mock path: speechSynthesis with a zh-CN voice
    const slog = [];
    const { speech, Utterance } = fakeSpeech(slog);
    const msvc = createVoiceService({ backend: createMockBackend(), hasSpeech: () => true });
    const mp = createVoicePlayer({ service: msvc, speech, Utterance });
    await mp.play({ heroineId: hid, text: '早上好。' });
    assert.deepEqual(slog, ['cancel', 'speak 早上好。 zh-CN zh']);
    return sa;
  }],
  ['voice UI: bubble for voice-worthy lines, corner button for other lines; autoplay only when ON and after interaction', async () => {
    const undo = installFakeDom();
    try {
      const { createDialogVoice } = await import('../src/ui/components/voiceBar.js');
      const { createDialogBox } = await import('../src/ui/components/beatPlayer.js');
      const f = audioFetch(() => ({ status: 200 }));
      const svc = createVoiceService({ backend: liveBackend(f), toAudioUrl: fakeUrl });
      const log = [];
      const player = createVoicePlayer({ service: svc, createAudio: fakeAudioFactory(log) });
      let auto = false;
      const dv = createDialogVoice({ player, service: svc, heroineId: hid, autoplay: () => auto });
      const bubble = dv.attach({ type: 'line', who: '@heroine', text: '我等你很久了。今天去哪？', voice: true }, H);
      assert.ok(bubble.classList.contains('voice-bubble'));
      assert.match(bubble.textContent, /3″/);
      const btn = dv.attach({ type: 'line', who: '@heroine', text: '嗯。' }, H);
      assert.ok(btn.classList.contains('voice-btn'));
      assert.equal(dv.attach({ type: 'narration', text: '「你好。」' }, H), null);
      assert.equal(dv.attach({ type: 'line', who: '你', text: '你好。' }, H), null);
      assert.equal(f.calls.length, 0, 'nothing is fetched until a tap (autoplay OFF)');
      // autoplay ON but no interaction yet: still nothing
      auto = true;
      dv.attach({ type: 'line', who: '@heroine', text: '早。', voice: true }, H);
      assert.equal(f.calls.length, 0);
      player.markInteracted();
      dv.attach({ type: 'line', who: '@heroine', text: '早。', voice: true }, H);
      await new Promise((r) => setTimeout(r, 0));
      assert.equal(f.calls.length, 1);
      dv.attach({ type: 'line', who: '@heroine', text: '普通的一句。' }, H);
      await new Promise((r) => setTimeout(r, 0));
      assert.equal(f.calls.length, 1, 'non-worthy lines never auto-play');
      // tapping the control plays it and does not reach the dialog box
      btn.click();
      await new Promise((r) => setTimeout(r, 0));
      assert.equal(f.calls.length, 2);
      assert.ok(btn.classList.contains('playing'));
      // dialog box with the adapter: a voice slot exists; without it (recollection) there is none
      const withVoice = createDialogBox({ aiLabel: 'AI 生成内容', voice: dv });
      assert.equal(withVoice.root.children.filter((c) => c.classList.contains('voice-slot')).length, 1);
      const plain = createDialogBox({ aiLabel: 'AI 生成内容' });
      assert.equal(plain.root.children.filter((c) => c.classList.contains('voice-slot')).length, 0);
      return f.calls.length;
    } finally {
      undo();
    }
  }],
  ['AI declaration covers 语音 alongside 对话、剧情与图像 (store, manifest source, settings statement)', () => {
    const cfg = buildConfig();
    for (const k of ['storeDeclaration', 'aiDisclaimer']) {
      for (const w of ['对话', '剧情', '图像', '语音']) assert.ok(cfg.compliance[k].includes(w), `${k} names ${w}`);
      assert.match(cfg.compliance[k], /人工智能生成/);
    }
    assert.equal(cfg.compliance.aiLabel, 'AI 生成内容');
    return cfg.compliance.storeDeclaration;
  }],
];
