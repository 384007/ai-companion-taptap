# 恋爱练习生 · AI 陪伴互动故事框架 V2.0

TapTap H5 (portrait mobile web) framework for an AI companion visual-novel game. The player opens a **story shelf**, picks a story, sets who they are in her world, watches a scripted prologue, then types anything, whether dialogue or actions. An LLM acts as director and heroine. The engine, not the LLM, tracks affection and story state. Episodes are generated without end, and memory is tiered so the prompt never outgrows its budget.

V2.0 adds two things on top of V1.0:

- **Online.** Anonymous player identity, cloud saves and a server-side heroine/story registry, against the gateway configured in `runtime-config.js`. A mock backend with the same interface runs every flow offline.
- **Story-first entry.** Home is a shelf of story modules (one flagship story per heroine at launch). Each story has a detail page, a per-story identity setup (nickname + role), a prologue, and suggested-reply chips during free play. The heroine carousel and character-mode free chat from V1 are still there.

- Vanilla JS ES modules, no framework, no runtime dependencies. Vite is the production bundler.
- Runs fully offline in **mock mode** (mock LLM + mock backend) when no gateway is configured.
- All in-game text is Simplified Chinese.

## Quick start

```bash
npm install          # installs Vite (dev dependency only)
npm run dev          # Vite dev server
npm test             # self-test suite, runs 3x and asserts identical results
npm run build        # Vite build -> dist/  then package -> release/taptap-h5/game/index.html
npm run build:static # same package without Vite (copies unbundled ES modules; works offline)
```

The output uses relative paths only (`base: './'`), so `release/taptap-h5/game/` can be zipped as the TapTap H5 package.

## Architecture map

```
index.html                  entry; loads runtime-config.js then src/main.js
public/
  runtime-config.js         packaging-time config overrides (no rebuild needed): gateway URL + token
  assets/heroines/          char-01.webp … char-10.webp (+ optional char-XX-h1..h4.webp)
  assets/stories/           optional story covers story-01.webp …
  assets/scenes/            optional <sceneTag>.webp backgrounds
src/
  config.js                 THE ONLY place for endpoints, models, economy numbers, filter lists, flags
  main.js                   bootstrap: wires every layer together
  core/
    eventBus.js             pub/sub (EV.* event names)
    store.js                observable state container
    save.js                 versioned save system + migration runner, corrupt-save backup
    schema.js               save schema v5 + MIGRATIONS chain (v1 -> v2 -> v3 -> v4 -> v5)
    util.js                 day keys, seeded RNG, hashing, capped lists
  net/                      V2 online layer
    auth.js                 AuthProvider interface, anonymous UUID provider, TapTap login stub
    http.js                 URL join, headers (X-Player-Id, Bearer token), fetch with timeout, /v1/tts + /v1/chat-photo request builders
    chatPhotos.js           live in-chat photos: backend.fetchChatPhoto, daily cap, silent degradation
    httpBackend.js          Backend INTERFACE + live adapter (registry, saves, ad reward, media, voice)
    mockBackend.js          mock adapter, same interface ("cloud" kept in local storage)
    backend.js              createBackend(cfg): live or mock from config
    cloudSync.js            boot-time conflict resolution, debounced upload, flush
  voice/                    heroine voice messages（语音条）
    spoken.js               spoken-text extraction (dialogue, not narration), duration estimate, voice-flag helper
    service.js              fetchVoice through the backend adapter, session cache, silent degradation
    player.js               one voice at a time: <audio> (live) / speechSynthesis (mock), play/pause, autoplay gate
  llm/
    openaiProvider.js       POST {baseUrl}/v1/chat/completions (+ X-Player-Id, turns-exhausted detection)
    router.js               ordered models, per-model timeout, retry, cooldown, fallback
    mockProvider.js         persona-aware scripted responder (same interface)
    index.js                createLLM(cfg): picks live or mock from config
  story/
    engine.js               one turn end to end (filter -> spend -> prompt -> LLM -> parse -> affection -> events -> memory -> episode)
                            story threads, identity, prologue, suggestions
    registry.js             bundled + remote heroines/stories, merged; the only content source for UI and engine
    storySchema.js          validator for story data modules (intros, endings)
    intros.js               starting scenarios (+ legacy single-prologue reader)
    endings.js              ending conditions, rarity, unlock hints
    status.js               in-world clock, weather, location -> the status header line
    memory.js               read-only long-term memory sections for the memory panel
    choices.js              choice points, pending-choice queue, persistent key flags, ifFlag callbacks
    scripted.js             written episodes: goals, S/A/B rating, cold follow-ups
    tension.js              cold periods, jealousy / misunderstanding triggers
    mood.js                 per-session mood roll, surprise events
    completion.js           per-story completion %, "cleared"
    media.js                per-heroine media library: entries, unlock rules, scene/mood selection, lazy loader
    chatMedia.js            in-chat photo / video messages: hint -> scene matching, mock live substitute, photo chip
    shelf.js                shelf grouping / filtering by heroine, season labels
    identity.js             nickname/role validation, defaults, {{nickname}}/{{role}} templating
    progress.js             shelf/profile progress summaries
    promptBuilder.js        persona card + story context + identity + story bible + summaries + recent turns under a token budget
    parser.js               defensive JSON parser (fences, repair, salvage, plain-text fallback)
    affection.js            5 stages, engine-owned delta, anti-spam, daily cap
    episodes.js             infinite episode engine (summary, bible merge, next-episode seed)
    gallery.js              recollection items, unlocks, completion %
    heroineSchema.js        validator for heroine data modules
    tokens.js               token estimator
  data/
    heroines/index.js       heroine registry (data layer)
    heroines/char-XX-*.js   one module per heroine
    stories/index.js        story manifest (data layer)
    stories/story-XX-*.js   one module per story
    mediaSamples.js         MOCK sample media library per heroine (served by the mock backend)
    scenes.js               scene tags -> name, image path, CSS gradient fallback, keywords
    beats.js                helpers for scripted beats
  economy/
    wallet.js               daily free turns, first-ever bonus, spend/refund, ad rewards
    turns.js                turn gate: local wallet (mock) or server-checked (live)
    checkin.js              daily check-in with streak rewards
    ads.js                  rewarded-ads provider INTERFACE + stub implementation
  compliance/
    filter.js               input/output keyword filter hooks (lists from config)
    guardrails.js           system-prompt guardrails (fictional adults, tasteful romance)
    sessionTimer.js         active-play timer, rest reminders at 60/120 min
  ui/
    app.js                  screen manager with animated transitions
    dom.js                  element helper + inline SVG icons
    components/             portrait (fallback), stage (layers/parallax), typewriter, beatPlayer, particles, overlays,
                            suggestions (reply chips), tabs
    screens/                splash, home (story shelf), storyDetail, identity, select (carousel tab), profile,
                            story (story mode + character mode), gallery (+ recollection), settings
  styles/main.css           dark luxe theme (charcoal, champagne gold, serif display, glass)
tests/                      zero-dependency runner + suites
scripts/                    build-static.mjs, package-taptap.mjs
```

Dependencies point one way: `ui → story/economy/compliance → llm/net/core → config`. Content lives in `data/` and reaches everything else only through `story/registry.js`. Only `main.js` knows every layer.

### Screen flow

```
splash ──(waits for online boot)──> home: story shelf ──> storyDetail ──> identity (first time, skippable)
   │                                   │                      │                    │
   │                                   │ tab 角色              │ cast               v
   │                                   v                      v                  story (prologue -> free play + chips)
   │                                 select (carousel) ──> storyDetail
   │                                   └── 档案 ──> profile ──> story (character mode: V1 free chat)
```

## Game systems

| System | Where | Notes |
| --- | --- | --- |
| Affection, 0-100 in 5 stages (初识 0 / 熟悉 20 / 心动 40 / 暧昧 60 / 恋人 80) | `story/affection.js`, `config.affection` | The LLM's `affectionDelta` is clamped to -3..+5 and weighted at 0.6. It is then combined with persona like/dislike keywords, anti-spam rules (too short, repeated) and a daily gain cap of 30 |
| Heart events | heroine `heartEvents[]` | Crossing a stage threshold upward plays a celebration overlay, then the scripted scene with optional event art, then unlocks the gallery entry. Each event triggers once |
| Infinite episodes | `story/episodes.js` | An episode closes after 14 turns, or earlier (minimum 6) when the LLM returns `episodeSummary`. The engine then requests a summary and bible update and seeds the next episode. Every step has a local fallback |
| Tiered memory | `promptBuilder.js` | (a) last 12 turns verbatim, (b) episode summaries, (c) the story bible: relationships, facts, promises, open hooks, flags, chronicle. Old summaries fold into the chronicle. The token budget is enforced exactly |
| Gallery / recollection | `story/gallery.js`, `ui/screens/gallery.js` | Opening plus 4 heart events per heroine. Completion % per heroine and overall. Unlocked scenes replay on the full stage |
| Daily rituals | engine `enter()` | Daily greeting scene per stage, daily free turns, +2 affection on the first chat of the day, 20 bonus turns on first launch |
| Economy | `economy/` | 30 free turns per day (reset, not stacked), 1 turn per message, refund when the LLM fails, rewarded ad +10 turns up to 5 times per day |
| Compliance | `compliance/` | AI labelling follows the owner's decision: (1) small UI-level labels only — one 10px "AI 生成内容" line in the top-right corner of the dialog box (story/chat and recollection), the AI disclaimer and 健康游戏忠告 on the first-open splash (and in settings), and the store-page declaration (`compliance.storeDeclaration`, written by the packager into `release/taptap-h5/manifest.json` as `aiContentDeclaration` and `STORE_AI_DECLARATION.txt`); (2) no visible mark on images — no badge over portraits, covers, gallery tiles or the media viewer; (3) implicit metadata labels stay in the served files because the client shows images as-is and never re-encodes them, and there is no in-game download / export (no save-image context menu, view-only video controls). The only `createObjectURL` in `src/` is the voice service turning a TTS MP3 into an `<audio>` source; `labelling.test.mjs` allows that one call and no other. Also: rest reminders, input blocklist (blocked input costs no turn and skips the LLM), output masking, guardrails in every system prompt |
| Saves | `core/save.js`, `core/schema.js`, `net/cloudSync.js` | Local cache in localStorage (in-memory fallback) plus the cloud copy. Migration chain. Unreadable or newer-version local saves are backed up to `lalxs.save.corrupt.<ts>`, never silently destroyed |
| Story mode | `story/engine.js`, `data/stories/` | Per-story thread `save.stories[storyId]`, identity setup, scripted prologue, then free play. Character mode keeps its own thread `save.heroines[id]`. Gallery unlocks are the union of both |
| Suggested replies | `parser.js`, `engine.js`, `ui/components/suggestions.js` | Optional `suggestions[]` from the LLM, cleaned by the engine (blocklist, no echo, max 3) and shown as chips. Tapping a chip sends it as the player's turn |

## Media library and many stories

**Library entries** are data: `{ id, url, kind: 'photo'|'video', scene, mood?, unlock, ref?, title?, poster?, use? }`.

| `unlock` | Collected (unlocked in the gallery) when | Can appear in scenes |
| --- | --- | --- |
| `free` | always | yes |
| `stage:N` | her best stage across story + character threads (or the peak stage reached) ≥ N | when unlocked |
| `heart-event` (+ `ref`, or `heart-event:h2`) | that heart event was reached and, in story mode, its choice made | when unlocked |
| `ending` (+ `ref`, or `ending:<id>`) | that ending was reached in any of her stories | when unlocked |
| `gallery` | it has been shown in play once (`save.media[heroineId].seen`) | yes, this is how it is discovered |

- **Sources and lazy loading.** The bundle ships only `portrait` and `avatar` per heroine; heroine modules carry no `photos`/`videos`. A library is the union of `photos[]`/`videos[]` on the heroine from the remote registry and `GET /v1/heroines/{id}/media`, fetched once the first time she is opened (story screen or gallery). Invalid entries are dropped; a later source wins per id. Images and videos are requested only when shown; gallery tiles load as they scroll into view, so 100+ entries per heroine is the normal case. No entry count is assumed anywhere.
- **Scene system.** Every reply, resume, greeting and `{ type: 'scene' }` beat asks `engine.mediaFor` for a photo with the same scene tag, preferring the same mood (seeded, deterministic). If none exists, the portrait stays. A beat may name a specific entry with `media: '<id>'`. Heart events reference their art by id (`heartEvents[].media`, e.g. `su-tang-h1`), and the gallery tile resolves it. The daily greeting plays a `use: 'greeting'` video when her library has one (muted inline; it is removed silently if it fails).
- **Gallery.** The gallery is grouped by heroine. Each heroine gets a 相册 section: photos then videos, locked tiles with the unlock hint, and per-heroine completion `写真 x/y · 视频 a/b · pct%`.
- **Mock mode.** `data/mediaSamples.js` builds a small library per heroine from the existing scene art: one photo per scene she uses, one per heart event, one per ending, and one greeting video. The mock backend serves it, so every media path runs offline. The video URL in the sample points at a file that does not ship, so in the browser it falls back to the portrait.

**Many stories per heroine.** Stories may carry `season` and `version` labels (1-16 characters, shown on cards and the detail page; the bundled ones are `第一季`). The shelf shows filter chips (全部 + each heroine with her story count) and one section per heroine. A heroine with several stories gets a horizontal row plus a "全部 ›" link to her filtered list. Within a heroine, stories sort by `no`, then season. From the 角色 tab, a heroine with several stories opens the shelf filtered to her.

## The game loop (story mode)

The chat box is the input method; the game is the loop around it. Character mode (profile → 自由聊天) stays the V1 free chat.

| Mechanic | Data | Engine rule |
| --- | --- | --- |
| Stage behaviour | `config.affection.stages[].behaviour` (override: `heroine.stageBehaviour[5]` or `story.stageBehaviour[5]`) | The current stage's behaviour prompt is in every system prompt (`【关系阶段 · X · 行为准则】`), in both modes. A stage reached for the first time is celebrated; re-reaching it after a drop shows "关系回暖"; a drop shows "关系降温". |
| Heart events with choices | `heroine.heartEvents[]` + `heroine.heartChoices[eventId] { prompt, options[2-3] }` | Crossing a threshold plays the written scene, then a **blocking** choice: free input returns `CHOICE_PENDING` (no LLM call, no turn spent) until `engine.choose()`. The option's `flag` becomes a key flag (never trimmed, rendered as `【她记得的选择】` every turn), plus optional `affection`, `memory`, `cold`/`warm`. All 10 heroines ship choices for all 4 thresholds. |
| Written episodes | `story.episodes[]`: `{ id, title, goal, hook, opening[], objective { minGain, keywords, flags }, bonusFlags, maxTurns, next, coldNext, choicePoint, completeBeats, coldBeats }`, `kind: 'mend'` for the cold follow-up | The goal completes once met and at least `story.scriptedEpisodeMinTurns` (3) turns were played → results screen with **S/A/B** (points = affection gained + 3 per bonus flag; S ≥ minGain+6, A ≥ minGain+2) → `next`. Reaching `maxTurns` first ends it **cold** → `coldNext` (a different written episode), which returns to the main line afterwards. After the written episodes, generated episodes take over. Every flagship story ships 3 main episodes + 1 mend episode. |
| Cold period | `config.tension`, `heroine.coldLines / coldStart / coldRecovery` | A turn at or below −3, or 2 negative turns in a row (or a choice with `cold: true`) starts a 4-turn cold period: gains are halved, her prompt turns cool and brief, the HUD shows 冷淡中. An apology (`tension.apologyKeywords` + her own keywords) or a `warm` option ends it early with her written recovery beat. |
| Tension scenes | `heroine.tensions[]`: one `jealousy` and one `misunderstanding` each, with trigger `keywords`, `minStage`, beats and a choice | Triggered by what the player types, at most once per `tensionCooldownTurns` (8). The choice is blocking; a bad answer can start a cold period. |
| Choice points | `episode.choicePoint { atTurn, prompt, options }`, surprises with `choice` | Offered alongside free input (non-blocking); typing instead drops it. Flags set here are called back later with `ifFlag` / `unlessFlag` on any written beat (episode openings already do this). |
| Mood & surprise | `heroine.moods[]` (3 each), `heroine.surprises[]` (2 each) | One mood is rolled per app session per heroine (seeded, stable for the session): `【今日状态】` in the prompt, a tinted greeting, gates surprises. On a quiet story turn a seeded roll (`surprise.chance` 0.15, cooldown 6 turns) may play an unseen surprise. |
| Daily rituals | `heroine.dailyGreetings`, `economy.dailyGreetingTurns`, `economy.checkinRewards` | First open of the day per heroine: greeting scene + 2 bonus turns. Home has a daily check-in with a streak (5,5,6,6,8,8,12 turns, cycling; a missed day restarts). |
| Collection | `story/completion.js` | Per-story %: prologue + 4 heart events completed + 3 main episodes completed + endings. A story is **cleared** when its main ending (`main: true`, else the rarest) is reached. Shown on the shelf, the detail page (with the episode list and ratings) and the gallery. |

In live mode the daily-greeting bonus is skipped (the server owns turns) and check-in still credits the local wallet only; a server endpoint for check-in is not part of the contract yet.

## Online architecture

```
              ┌──────────── client (H5) ─────────────┐
 local storage│ lalxs.playerId  lalxs.save  lalxs.registry │
              └──────┬────────────┬────────────┬──────┘
                 AuthProvider  CloudSync    Registry
                     │            │            │
                     └──── Backend adapter ────┘   (live: httpBackend · mock: mockBackend)
                                  │  every request: X-Player-Id + Authorization: Bearer <gateway token>
                          gateway (backend.baseUrl, default llm.baseUrl)
                            ├── GET  /v1/heroines
                            ├── GET  /v1/saves/{playerId}   PUT /v1/saves/{playerId}
                            ├── POST /v1/chat/completions    (server-checked turns)
                            └── POST /v1/wallet/{playerId}/ad-reward   (optional, see below)
```

Boot order (`src/main.js`):

1. **Identity.** `net/auth.js` reads `lalxs.playerId` or creates a v4 UUID and stores it. The anonymous id is the account until TapTap login is wired (`createTapTapAuthProvider` is an interface + TODO only).
2. **Registry.** Bundled heroines and stories, then the cached remote payload from the last successful fetch, so offline launches show the same content.
3. **Local save** (migrated), engine, turn gate.
4. **While the splash is showing**, the registry fetch and the cloud-save handshake run in parallel. Tapping the splash waits for both, bounded by `backend.timeoutMs` (6 s). Then the shelf opens.

Live or mock is decided by config only: `backend.mode: 'auto'` is live when `backend.baseUrl` or `llm.baseUrl` is set. The gateway token is `backend.token`, falling back to `llm.apiKey`, the same value runtime config already carries.

### API contract as implemented on the client

All paths are relative to the gateway base URL; a trailing `/v1` on the base is tolerated. Every request sends `X-Player-Id: <uuid>`, and `Authorization: Bearer <token>` when a token is configured. Bodies are JSON.

| Call | Request | Success | Other responses |
| --- | --- | --- | --- |
| `GET /v1/heroines` | — | `200 { version, heroines: [heroineModule…], stories?: [storyModule…] }` | Non-2xx, malformed body or network error: the client keeps the bundled + cached registry |
| `GET /v1/saves/{playerId}` | — | `200 <save JSON>` | `404` = no cloud save yet. Network error / timeout = offline session |
| `PUT /v1/saves/{playerId}` | the full versioned save (`version`, `updatedAt`, …) | any `2xx` (body optional, `{ ok, updatedAt }`) | Failure keeps the upload pending; the next mutation or page-hide retries |
| `POST /v1/chat/completions` | OpenAI-compatible body (unchanged from V1) | `200 { choices:[{message:{content}}] }`, optional header `X-Turns-Remaining: <n>` | **Turns exhausted:** any non-2xx (402 recommended), or a 200 without `choices`, with `{"error":{"code":"turns_exhausted","message":"…","balance":0,"resetAt":"…","adsLeft":3}}`. `{"error":"turns_exhausted"}` is accepted too |
| `GET /v1/heroines/{id}/media` | — | `200 { photos: [entry…], videos: [entry…] }` | `404/405/501` = none beyond the registry's `photos`/`videos`; network error = retried next time. **Client-side proposal, not part of the owner's contract** |
| `POST {llm.baseUrl}/v1/tts` | `{ heroineId, text }` (text ≤ 300 chars), chat auth | `200 audio/mpeg` (MP3, 24 kHz mono) | `400` empty text, `401` unauthorized, `502` synthesis failed, network error: that line shows no voice for the session. See "Voice messages" |
| `POST /v1/chat-photo` | `{ heroineId, hint, sceneTag }` (`sceneTag` may be `""`), gateway auth | `200 { url: "<absolute https jpg URL>", remaining: <int> }` | `429 { error: "daily_cap" }`: no live photo requests until the next local day. Any other status, a null / non-https URL, bad JSON or a network error: no photo, silently. See "Photo and video messages" |
| `POST /v1/wallet/{playerId}/ad-reward` | `{ placement, at }` | `200 { balance? }` | `404/405/501` = not implemented; the client tolerates it. **This endpoint is a client-side proposal, not part of the owner's contract** |

Registry merge (`story/registry.js`):

- Remote wins per id, as a whole object. Remote entries that fail `validateHeroine` / `validateStory`, or whose portrait/cover is not an `https://` URL or an `assets/` path, are dropped and the bundled version stays.
- A replaced heroine keeps the bundled portrait as `portraitFallback`, so an absolute remote portrait that fails to load falls back to the packaged file, then to the gradient placeholder.
- Stories come from `payload.stories[]` and from a `story` object embedded in a remote heroine. A heroine with no story at all gets one derived from her data, so a heroine added server-side shows up on the shelf with zero package changes.
- Remote heroines must use scene tags that exist in `data/scenes.js`; scenes are not remote yet.

Cloud saves (`net/cloudSync.js`):

- At launch: fetch the cloud save, migrate it, keep the newer of local and cloud by `updatedAt`. Tie = in sync, nothing uploaded. If the local copy is newer (or the cloud is empty) it is uploaded. An older-version cloud save is migrated and re-uploaded.
- `ctx.persist()` is called after every meaningful mutation. It stamps `updatedAt`, writes locally, and schedules a debounced upload (`backend.saveDebounceMs`, 1.5 s). Page hide / background flushes immediately (`keepalive`).
- Offline at launch = local only for that session; uploads resume at the next launch, where `updatedAt` decides.
- A cloud save with a higher schema version than this client is never overwritten (sync status `blocked`).
- Conflict resolution is last-writer-wins on device clocks, as specified. Two devices can only share an id once TapTap login is wired.

Turn economy:

- **Mock / local** (`turnsAuthority` resolves to `local`): the V1 wallet decides, unchanged.
- **Live** (backend and LLM both live): the server decides. The client does not block or deduct locally. A turns-exhausted reply makes the router stop (no retries, no fallback model), the engine returns `NO_TURNS`, and the story screen opens the existing rewarded-ad / refill modal. The HUD shows the last balance the server reported, or `—`. A completed rewarded ad is reported to the optional ad-reward endpoint.

## Voice messages（语音条）

Heroine lines in the story screen and the character chat screen can be heard. Code: `src/voice/` + `ui/components/voiceBar.js`; config: `voice` in `config.js`.

**Endpoint contract (server-side, live).** `POST {llm.baseUrl}/v1/tts` with the same auth as chat (`Authorization: Bearer <llm.apiKey>`, `X-Player-Id`) and the JSON body `{ "heroineId": "<client heroine id>", "text": "<spoken text>" }`. Success is `200 audio/mpeg`. The server picks the voice per heroine, caps text at 300 chars and caches identical (heroine, text) requests. `GET /v1/voices` exists but the client does not call it. The request goes through the backend adapter (`backend.fetchVoice`), never through a `fetch` in UI code.

**Playback paths.** Live: the MP3 blob becomes an object URL played by an `<audio>` element (playback only; there is no download or export). Mock: the mock backend answers `{ synth: true }` and the line is spoken with `speechSynthesis`, using a zh-CN voice when the device has one. With no playback path (mock without `speechSynthesis`) the voice UI is not rendered at all.

**What she says.** `extractSpokenText` speaks her dialogue, not narration. It strips status-header lines (`[...]` / `【...】`), markdown markers and asterisks, picks the 「…」 / “…” quoted segments in order, and falls back to the first two sentences when there are none. Stage directions in （…） are dropped and the result is capped at 300 chars. An empty result means no voice UI. In the dialog box, a heroine `line` beat is already her dialogue, so a line without quotes is spoken whole rather than cut to two sentences. Narration beats, other characters and the player never get voice UI.

**Voice-worthy lines.** The engine sets `voice: true` on the beats it already produces for these moments. No heroine-specific code is involved.
- the daily greeting line
- every heroine line of a heart-event scene
- the closing heroine line of the prologue (story mode) and the opening (character mode)
- the first heroine reply after a stage-up. The cue is kept in `hs.voiceCue` until a reply with a heroine line arrives, which may be the heart-choice reaction or the next turn.

Voice-worthy lines render a WeChat-style bubble: speaker icon, bars that animate while playing, and the duration in seconds. The duration comes from the audio metadata once it loads; before that it is estimated at about 4.5 chars/sec. Every other heroine line gets a small speaker button in the dialog's corner, which fetches on tap. A tap toggles play and pause, and a pulse shows while the MP3 is being fetched.

**Rules.** Only one voice plays at a time; moving to the next beat or leaving the screen stops it. Each (heroineId, text) is requested at most once per session, and failures are cached too, so a line that got a 502 is not retried on every tap. Any failure (network, 4xx/5xx, a non-audio body, a blocked `play()`) degrades silently: the control hides, nothing is shown to the player, and the story never waits on voice.

**Autoplay setting.** Settings → 语音 → 「语音自动播放」 (`save.settings.voiceAutoplay`), default OFF and persisted with the other settings. When it is ON, voice-worthy lines play as they appear, but only after the player's first pointer or key interaction with the page, as browser autoplay policy requires. Saves from before this setting read as OFF.

**AI declaration.** Voice is AI-generated content, so `compliance.storeDeclaration` (which becomes the manifest's `aiContentDeclaration` and `STORE_AI_DECLARATION.txt`) and `compliance.aiDisclaimer` (splash, story menu, settings) now name 语音 alongside 对话、剧情与图像. The presentation rules are unchanged: one small corner line on the chat/story page, the first-open notice, and no marks on media.

## Photo and video messages（图片 / 视频消息）

Supplement 5. Code: `story/chatMedia.js` (rules), `net/chatPhotos.js` (live service), `ui/components/mediaMessage.js` + `mediaViewer.js` (UI); config: `chatMedia` in `config.js`.

**Reply protocol.** A chat reply may carry an optional `"photo": { "source": "library" | "live", "hint": "<short English phrase>" }`, and `"video": { "source": "library", "hint": "…" }`. The parser (`toMediaRequest`) drops anything malformed without a trace: a non-object, an unknown source, a missing, empty, non-string or over-80-char hint, or a hint that is not printable ASCII. The system prompt documents the `photo` field. `video` is not advertised yet because libraries ship no videos.

**Library photos.** The hint's English words pick scene tags (the tag's own words plus `SCENE_HINT_WORDS` in `data/scenes.js`). Then the supplement-3 `pickSceneMedia` runs unchanged on those tags: scene tag, mood preferred, unlock rules applied. No match means no photo. A sent photo is recorded on the heroine's turn (`turn.media[]`) and collects `gallery` entries like a scene photo does.

**Live photos.** The turn returns `photoRequest` and the text plays first. The story screen calls `engine.deliverPhoto`, which goes through `backend.fetchChatPhoto` to `POST {gateway}/v1/chat-photo`, using the same base URL and Bearer token as the other gateway calls plus `X-Player-Id`. The request starts as soon as the reply arrives; after her reply has played, the screen waits up to `chatMedia.inlineWaitMs` (8 s) so the promised photo lands in the same turn, before anything else the turn causes (episode card, next opening). A slower photo arrives later as her next message, as soon as the screen is idle. A `429 daily_cap`, or a success with `remaining: 0`, stops live requests for the rest of the local day. Every failure is silent.

**Mock mode.** The mock backend answers `{ substitute: true }`. The engine then sends a library photo for the hint, else one for the current scene, else any available photo of hers, else her portrait (the existing placeholder). No gateway call is made. The mock responder answers photo intent (照片 / 自拍 / 发张 / photo / selfie …) with a `live` photo field.

**Suggestion chip.** 「让她发张照片」 (`chatMedia.photoChip`) is added to a set of 2-3 model suggestions from turn 3, then every 5 turns, skipped within 5 turns of her last photo. It is also added (to 1-3 suggestions) whenever the player's line or her reply mentions photos, places or objects (`chatMedia.chipContextWords` plus every 2+ character scene keyword), at least `chipContextGap` (3) turns after her last photo and after the chip was last offered. Never right after the player asked for a photo. Tapping it sends the text as an ordinary turn, which spends a turn.

**Rendering.** A `photo` or `video` beat shows a rounded media bubble in the dialog box under her nameplate, and a compact one in 对话记录. Tapping the bubble opens the media viewer and does not advance the dialog. The viewer closes with the × in its header, a tap on the backdrop, or a tap beside the photo. Videos show their poster with a play mark and play in a plain player with the same settings as the media library (`controlslist="nodownload noremoteplayback"`, `disablepictureinpicture`). There is no badge on media and no download or export entry, and the image takes no long-press. The page-level AI label is unchanged.

## Social circle and jealousy（多女主社交圈）

Supplement 6. Code: `data/social.js` (data pack), `story/socialGraph.js`, `story/jealousy.js`, `story/social.js`; config: `social` in `config.js`. Wired in `main.js`; the engine runs without it when not passed (tests' `makeEngine` default).

- **Graph.** Undirected edges `{ a, b, note, closeness }` plus a vague label per heroine（"投行的人"）. A new heroine joins by data only: an entry in a pack, or `heroine.social = { label, links: [{ with, note, closeness }] }` on her module / remote registry entry.
- **Ledger.** `save.social` (schema v5, migrated from v4 with snapshots seeded from existing threads, cloud-synced with the save): per heroine stage, affection, latest milestone (name + time), jealousy 0-100, plus bookkeeping (armed tiers, seen milestones, mentions, carry-over). A line writes its snapshot on every turn / choice; a line reads the global snapshot when it opens.
- **Awareness.** She reacts to another woman only through a direct edge, one hop of gossip via a mutual friend, a mention (engine: full name in the input; model: validated `mention` field), or an encounter. What she perceives is vague text, never numbers.
- **Jealousy.** Milestone perception +15..30 (closeness × milestone weight; only from stage 熟悉), soothing −10 / exclusive date −18 / commitment −25 (keywords or scene choices), decay 8 per game day (local calendar day). The reply's `jealousyDelta` is clamped to ±10 and ignored on a turn where an engine event already changed it. Tiers 30 / 60 / 85 fire once per upward crossing, then the value falls back to that tier's floor; a tier re-arms below its threshold. 30: she probes in her next reply. 60: a written jealousy scene with a blocking choice (good: affection up, jealousy down; bad: −5..−10 and a short cold period). 85: an encounter if possible, else a confrontation scene. Scenes that fire on a busy turn wait for the next quiet one.
- **Encounters.** Two connected heroines both at stage ≥2, one of them at jealousy ≥60: scripted at 85, otherwise a seeded 30% roll on a quiet turn; 3-day cooldown per pair. Three-way scene, options 坦诚 / 圆场 / 偏向她 / 偏向另一位; the other heroine's affection change and coldness are carried over and applied when her line opens.
- **Prompt.** Each turn adds a compact block: rivals directly connected to her that the player has progress with (name + note + vague status), second-hand news (gossip unnamed), her tier and last trigger, a tone guard. Nothing is injected when there is nothing to say.
- Story mode gets scenes and encounters; character mode (free chat) shares the ledger, prompt slice and scene beats but never queues choices. Nothing locks a line or deletes data.

## Story mode

### How to add a story

No engine or UI code changes. The story count is never hard-coded; the shelf, tests and settings read it from the registry.

1. Copy any module in `src/data/stories/` to `story-11-yourname.js` and fill in:
   `id` (kebab-case), `heroineId` (a registered heroine), `no` (shelf order within that heroine), `title`, `hook` (one line, at most 40 chars), `cover` (optional, `assets/stories/…` or `https://…`), `tags[1-5]`, `synopsis` (second person, ending on the inciting moment), `worldNotes[]` (facts injected into every prompt), `roles[2-3]` (`{ id, name, desc }`; `custom` is reserved), `defaultNickname` (at most 8 chars), `intros[1+]`, optional `endings[]`.
   - **intro** (starting scenario): `{ id, title, summary, sceneTag, startDate: 'MM-DD', startTime: 'HH:MM', beats[], starters[≤3], firstEpisode? }`. Each story ships one at launch; with two or more, the detail page shows a scenario picker. The V2.0 shape (`prologue { title, sceneTag, beats }` + top-level `starters`) is still accepted and read as one intro with id `main`.
   - **ending**: `{ id, title, rarity: 'N'|'R'|'SR'|'SSR', summary, sceneTag?, beats[], conditions: { minStage?, maxStage?, flags?[], anyFlags?[], minEpisode?, minTurns? } }`. Stages are ids from `config.affection.stages` (`stranger` … `lover`). A flag matches a long-term flag of the thread by exact key or substring; `heart:<eventId>` matches a heart event already unlocked. Each flagship story ships an SSR ending (`lover` + her final heart event) and an N ending (episode 6 or later while still at `familiar` or below).
2. Intro and ending beats use the helpers from `data/beats.js` and may contain `{{nickname}}` and `{{role}}`. The engine appends the heroine's `opening.beats` (the first meeting) to the chosen intro, with a scene switch to her opening scene. A `{ type: 'scene', sceneTag }` beat switches the stage background mid-prologue. The detail page renders the same beats (`engine.prologueBeats`) as a full preview before the player enters.
3. Register it in `src/data/stories/index.js` (one import, one array entry), or serve it from `GET /v1/heroines` in `stories[]`.
4. Run `npm test`. `tests/stories.test.mjs` validates every registered story and its heroine link. `tests/extensibility.test.mjs` adds an 11th heroine plus her story as pure data, bundled and server-side.

### How identity setup flows into prompts

1. **Story detail → identity screen** (`ui/screens/identity.js`): nickname (what she calls you, at most 8 chars) and one of the story's preset roles or a free-text custom role (at most 40 chars). "跳过" stores the story defaults (`defaultNickname`, first role).
2. **`engine.setIdentity(save, storyId, input)`** validates with `story/identity.js`: trims, strips control characters and `{}`, checks length, and rejects anything on the input blocklist. It stores `{ nickname, roleId, customRole, skipped }` on the story thread `save.stories[storyId].identity`, which syncs to the cloud with the rest of the save.
3. **Prologue:** `{{nickname}}` / `{{role}}` tokens in the beats are filled from the resolved identity.
4. **Every turn:** `buildTurnMessages` adds a story block to the system prompt: title, synopsis, world notes, then `【玩家身份 · 每轮都必须遵守】` with the nickname and the role name + description, or the custom role marked as player-defined and subordinate to the guardrails. The persona card's "对玩家的称呼" line follows the nickname. The system prompt is never trimmed by the token budget, so identity is present on every turn. Editing identity from the detail page takes effect on the next turn. Episode-seed prompts get the same block.
5. The mock provider receives the resolved identity as `meta.identity` and sometimes addresses the player by nickname.

6. **设定卡 (player note).** Up to 500 characters of free-text facts about the player, per story save (`hs.playerNote`). The identity screen encourages filling it before turn 1; the story menu's 设定卡 sheet edits it any time. It goes through the same cleaning and blocklist as identity, and is rendered into the `【玩家设定卡】` block next to nickname and role on every turn.

Character mode (profile → 自由聊天) sends no story, identity or note block, exactly like V1.

### Status header, endings and memory panel

- **Status header.** Every story reply opens with a slim line: `10月30日 周五 · 15:36 · 多云 · 杭州 · 花艺咖啡馆`. The in-world clock (`hs.world`) starts at the intro's `startDate`/`startTime`, advances `story.minutesPerTurn` (6) per turn, jumps forward when the scene moves to a different time of day (`time` in `data/scenes.js`), and starts a new day with each episode. Weather is seeded per story and day, with rain scenes forcing rain and a sad mood turning a clear sky overcast. Location is the scene name, prefixed with her city. The current status is also given to the model as `【此刻】` in the memory message. Each heroine turn stores its status line, which the backlog shows.
- **Endings.** The engine checks ending conditions every `story.endingCheckEvery` turns (3), on any stage change, and when an episode closes. A reached ending is recorded once in `hs.endings`, plays a rarity card and its beats, and the story continues. The detail page lists endings (hidden title plus unlock hint until reached); the gallery shows ending cards per heroine, and reached ones can be replayed.
- **Memory panel.** 她的记忆 in the story menu is a read-only view of the thread's long-term memory: facts and flags, promises, relationships, open hooks, closed episode summaries and the folded chronicle (`story/memory.js`).

New story-thread fields (`introId`, `playerNote`, `world`, `endings`) are optional; the engine fills defaults for threads written by V2.0, so the save schema stays at v4.

### Suggested replies

The turn JSON gains an optional `suggestions: [string]`. The parser accepts strings, `{text}` / `{label}` objects, numbered lists or a newline-joined string, and returns `[]` when the field is missing or malformed. The engine drops lines that hit the input blocklist or repeat the player's input, masks the rest and keeps at most 3, storing them on the thread so they reappear on resume. The story screen renders them as chips above the input; tapping one sends its text through the same `send` path as typed input. Chips are disabled while a turn is in flight. The mock provider writes 2-3 suggestions on about 7 of 8 replies and omits them otherwise, so the absent case is exercised too.

## How to add a heroine

No engine or UI code changes.

1. Copy any module in `src/data/heroines/` to `char-11-yourname.js` and fill in the fields:
   `id` (kebab-case), `no`, `name`, `pinyin`, `age` (adult), `job`, `city`, `tagline`, `personality[]`, `summary`, `background`, `theme {from,to,accent}`, `portrait`, `voice {style, habits, catchphrases, addressPlayer}`, `likes[]`, `dislikes[]`, `affectionHints {likes[], dislikes[]}` (keywords that drive engine scoring), `goal`, `secret` (long-arc hook), `personaCard`, `mannerisms[]`, `scenes[]` (tags from `data/scenes.js`), `opening {title, sceneTag, beats[3-5]}`, `firstEpisode`, `episodeSeeds[]`, `heartEvents[]` (one per stage 1-4), `dailyGreetings[5]`, `mockLines {happy, shy, annoyed, thoughtful, neutral}`.
2. Register it in `src/data/heroines/index.js` (one import and one array entry, both in the data layer), and add her story (see "How to add a story"). Or skip the package entirely and serve her from `GET /v1/heroines`; `portrait` may then be an absolute `https://` URL.
3. Add `public/assets/heroines/char-11.webp` and, optionally, `char-11-h1.webp` … `h4.webp`.
4. Run `npm test`. The validator checks the module. `tests/extensibility.test.mjs` shows an 11th heroine running through the unchanged engine.

To add a scene, add an entry to `SCENES` in `src/data/scenes.js` (gradient plus keywords) and optionally drop `public/assets/scenes/<tag>.webp`.

## Configuring the LLM backend

The backend is set in config only. `src/config.js` holds the defaults and can be overridden, in order of precedence:

1. **Runtime (recommended for TapTap packaging):** edit `game/runtime-config.js`:
   ```js
   window.__LALXS_CONFIG__ = {
     llm: {
       baseUrl: 'https://your-proxy.example.com', // the game POSTs {baseUrl}/v1/chat/completions
       apiKey: '',                                 // leave empty if your proxy injects the key
       models: [
         { id: 'primary-model',  timeoutMs: 20000, jsonMode: true },
         { id: 'fallback-model', timeoutMs: 15000 },
       ],
     },
   };
   ```
2. **Build time:** `VITE_LLM_BASE_URL`, `VITE_LLM_API_KEY`, `VITE_LLM_MODELS=modelA,modelB`, `VITE_LLM_MODE=auto|live|mock`.

Model entry fields: `id`, `timeoutMs`, `maxTokens` (default 900), `temperature` (default 0.9), `jsonMode` (sends `response_format: json_object`). Router settings: `retriesPerModel` (default 1), `retryDelayMs`, `cooldownMs` (default 60 s). HTTP 4xx errors other than 408/429 are treated as configuration errors: the router skips the remaining retries and moves to the next model.

> Security: anything shipped in an H5 bundle is readable by players. Put the real API key in a server-side proxy and leave `apiKey` empty in the client.

The model must return a JSON object:
`{ narration, dialogue:[{who,text}], affectionDelta, sceneTag, moodTag, episodeSummary?, flagsSet?[], suggestions?[] }`.
The parser also accepts code fences, trailing commas, bare keys, single quotes, truncated output and plain prose with `名字：台词` lines.

## Mock mode

When `llm.mode` is `auto` (the default) and no `baseUrl` + models are configured, the game uses `llm/mockProvider.js`, and with no base URL at all the backend is `net/mockBackend.js` (cloud saves and the registry go to a "server" kept in `lalxs.mockServer`). Mock mode goes through the same router, parser and engine as live mode. Its replies use each heroine's `mannerisms`, `mockLines`, `catchphrases` and `affectionHints`, so likes produce happy replies with a higher delta and dislikes produce annoyed replies. It also writes episode summaries and seeds. Output is deterministic per (heroine, input, turn number), and about 20% of replies come wrapped in code fences to exercise the parser. Settings shows `MOCK` or `LIVE`. Force mock mode with `llm.mode: 'mock'`.

## Rewarded ads

`economy/ads.js` defines the interface `{ isAvailable(placement), show(placement) -> {rewarded} }`. In live mode `economy/turns.js` also reports a completed ad to the backend. V1.0 ships `createStubAdsProvider`. To wire the TapTap SDK later, implement the same shape and return it from `createAdsProvider`. Callers stay unchanged.

## Saves and migrations

The current schema is v4 (`core/schema.js`). v3 → v4 adds `updatedAt` (derived from `savedAt`), `stories: {}` and `lastStoryId`; V1 heroine threads stay as character-mode threads. Cloud saves go through the same chain on download. To evolve it, bump `SAVE_VERSION`, add `MIGRATIONS[SAVE_VERSION - 1] = (data) => newData`, and add a case to `tests/save.test.mjs`.

## Tests

`node tests/run.mjs --repeat 3` (`npm test`) runs every suite three times and compares a SHA-256 signature of the results. The suites cover:

- router fallback order, retries, cooldown, non-retryable errors, provider URL and headers
- parser: valid, fenced, repaired, truncated, salvaged and plain-text inputs
- save migration chain v1->v2->v3->v4, corrupt and newer-version backups
- affection stage thresholds, clamping, likes/dislikes, anti-spam, daily cap, heart events
- the episode summary flow with the mock LLM, infinite seeding, fallbacks, chronicle folding, token budget
- economy: grant, spend, refund, daily reset, ads cap, engine NO_TURNS and refund
- content validation, compliance filters, session timer, gallery completion
- module-graph and static-build checks, and adding a heroine with no engine changes
- AI labelling: one small UI label in the dialog corner, no marks on images, splash + store declaration, no download/export or image re-encoding (`labelling.test.mjs`)
- remote registry merge: remote wins per id, invalid entries rejected, portrait fallback, derived and embedded stories, cache, offline fetch, HTTP contract (`registry.test.mjs`)
- cloud saves: conflict resolution, debounce, offline sessions, retry, newer-version and corrupt cloud saves, migration on download, HTTP contract, player id (`cloudsync.test.mjs`)
- identity validation and injection into every turn's prompt, separate story/character threads, prologue composition (`identity.test.mjs`)
- suggestions parsing, engine cleaning, mock generation, chip controller and DOM chip send (`suggestions.test.mjs`)
- story registry validation and heroine links (`stories.test.mjs`)
- turns-exhausted handling, X-Player-Id on chat, server-checked turn gate, ad reporting, config resolution (`online.test.mjs`)
- gameplay loop: shipped data coverage, stage behaviour switching, stage up/down/regained, heart-event blocking choice + flag persistence + callbacks, character-mode V1 heart events, episode goal completion + S/A/B rating, stalling into the mend episode and back, choice points, cold-period trigger/scaling/recovery, tension scenes, mood roll + greeting bonus, surprises, check-in streaks, SSR ending after the final heart choice, per-story completion (`gameplay.test.mjs`)
- media library: a 137-entry fixture for one heroine, validation, dedupe, lazy loading (one fetch, cached, offline retry), HTTP and mock endpoints, every unlock kind, scene-tag + mood selection and portrait fallback, engine replies / heart-event ids / greeting video, mock sample libraries, bundle ships only portrait + avatar; shelf grouping and filtering with 7 stories for one heroine, season labels (`media.test.mjs`)
- voice messages: spoken-text extraction (quotes, fallback, headers/markdown, 300 cap, empty), `/v1/tts` request builder and live adapter, silent degradation (502/401/non-audio/network/offline), session cache, autoplay setting default + persistence, engine voice flags (prologue, opening, greeting, heart event, first reply after stage-up), single playback + pause/resume + metadata duration, speechSynthesis path, voice UI bubble vs corner button and the autoplay gate, AI declaration wording (`voice.test.mjs`)
- photo / video messages: `photo` / `video` field parsing (valid, malformed ignored), hint -> scene matching with mood and unlock rules, `/v1/chat-photo` request + live adapter, silent degradation (429/500/404/null or http URL/bad JSON/network), daily cap and next-day reset, mock-mode substitution + portrait placeholder, the 「让她发张照片」 chip schedule and turn routing, video beats, bubble / player / dialog rendering with no download / PiP / badge (`chatMedia.test.mjs`)
- multi-intro schema and registry validation, intro selection, preview = played beats, second-person synopses, status header clock/weather, player-note cleaning and per-turn injection, ending conditions and periodic checks, memory panel (`supplement.test.mjs`)

## Known limits of V2.0

- Portrait, cover and scene images are supplied at packaging time (or as https URLs from the registry). Until then the UI shows the designed gradient placeholders.
- The TapTap ad SDK and platform moderation API plug in behind the existing interfaces (`ads.js`, the `extraCheck` hook in `filter.js`).
- TapTap login is an interface stub. Until it ships, the anonymous id lives on one device, so clearing site data starts a new player.
- The ad-reward endpoint is a client proposal; the server owner needs to implement or reject it.
- Remote heroines can only use scene tags bundled in `data/scenes.js`.
- Browser calls to the gateway are cross-origin; the gateway must allow `X-Player-Id`, `Authorization` and `Content-Type` in CORS and answer `OPTIONS` (this includes `POST /v1/tts` and `POST /v1/chat-photo`).
- Chat photos: the live daily cap is remembered per session (in memory), so a reload costs at most one capped request. Video messages have a rendering and data path only; nothing generates videos.
- Voice: object URLs for fetched MP3s are kept for the session and never revoked (small, cache-backed). `speechSynthesis` pause/resume is unreliable on some Android WebViews, so in mock mode a pause tap may not take effect. The voice UI has not been checked on a real TapTap device.
