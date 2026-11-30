# 恋爱练习生 · AI 陪伴互动故事框架 V1.0

TapTap H5 (portrait mobile web) framework for an AI companion visual-novel game. The player picks one of 10 heroines, enters her storyline and types anything, whether dialogue or actions. An LLM acts as director and heroine. The engine, not the LLM, tracks affection and story state. Episodes are generated without end, and memory is tiered so the prompt never outgrows its budget.

- Vanilla JS ES modules, no framework, no runtime dependencies. Vite is the production bundler.
- Runs fully offline in **mock mode** when no backend is configured.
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
  runtime-config.js         packaging-time config overrides (no rebuild needed)
  assets/heroines/          char-01.webp … char-10.webp (+ optional char-XX-h1..h4.webp)
  assets/scenes/            optional <sceneTag>.webp backgrounds
src/
  config.js                 THE ONLY place for endpoints, models, economy numbers, filter lists, flags
  main.js                   bootstrap: wires every layer together
  core/
    eventBus.js             pub/sub (EV.* event names)
    store.js                observable state container
    save.js                 versioned save system + migration runner, corrupt-save backup
    schema.js               save schema v3 + MIGRATIONS chain (v1 -> v2 -> v3)
    util.js                 day keys, seeded RNG, hashing, capped lists
  llm/
    openaiProvider.js       POST {baseUrl}/v1/chat/completions
    router.js               ordered models, per-model timeout, retry, cooldown, fallback
    mockProvider.js         persona-aware scripted responder (same interface)
    index.js                createLLM(cfg): picks live or mock from config
  story/
    engine.js               one turn end to end (filter -> spend -> prompt -> LLM -> parse -> affection -> events -> memory -> episode)
    promptBuilder.js        persona card + story bible + summaries + recent turns under a token budget
    parser.js               defensive JSON parser (fences, repair, salvage, plain-text fallback)
    affection.js            5 stages, engine-owned delta, anti-spam, daily cap
    episodes.js             infinite episode engine (summary, bible merge, next-episode seed)
    gallery.js              recollection items, unlocks, completion %
    heroineSchema.js        validator for heroine data modules
    tokens.js               token estimator
  data/
    heroines/index.js       heroine registry (data layer)
    heroines/char-XX-*.js   one module per heroine
    scenes.js               scene tags -> name, image path, CSS gradient fallback, keywords
    beats.js                helpers for scripted beats
  economy/
    wallet.js               daily free turns, first-ever bonus, spend/refund, ad rewards
    ads.js                  rewarded-ads provider INTERFACE + stub implementation
  compliance/
    filter.js               input/output keyword filter hooks (lists from config)
    guardrails.js           system-prompt guardrails (fictional adults, tasteful romance)
    sessionTimer.js         active-play timer, rest reminders at 60/120 min
  ui/
    app.js                  screen manager with animated transitions
    dom.js                  element helper + inline SVG icons
    components/             portrait (fallback), stage (layers/parallax), typewriter, beatPlayer, particles, overlays
    screens/                splash, select, profile, story, gallery (+ recollection), settings
  styles/main.css           dark luxe theme (charcoal, champagne gold, serif display, glass)
tests/                      zero-dependency runner + suites
scripts/                    build-static.mjs, package-taptap.mjs
```

Dependencies point one way: `ui → story/economy/compliance → llm/core → config`. Content lives in `data/`. Only `main.js` knows every layer.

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
| Compliance | `compliance/` | "AI生成" badges on portraits, cards, gallery tiles and the dialogue box. AI disclaimer and 健康游戏忠告 on splash and settings. Rest reminders. Input blocklist (blocked input costs no turn and skips the LLM). Output masking. Guardrails in every system prompt |
| Saves | `core/save.js`, `core/schema.js` | localStorage, falling back to in-memory storage. Migration chain. Unreadable or newer-version saves are backed up to `lalxs.save.corrupt.<ts>`, never silently destroyed |

## How to add a heroine

No engine or UI code changes.

1. Copy any module in `src/data/heroines/` to `char-11-yourname.js` and fill in the fields:
   `id` (kebab-case), `no`, `name`, `pinyin`, `age` (adult), `job`, `city`, `tagline`, `personality[]`, `summary`, `background`, `theme {from,to,accent}`, `portrait`, `voice {style, habits, catchphrases, addressPlayer}`, `likes[]`, `dislikes[]`, `affectionHints {likes[], dislikes[]}` (keywords that drive engine scoring), `goal`, `secret` (long-arc hook), `personaCard`, `mannerisms[]`, `scenes[]` (tags from `data/scenes.js`), `opening {title, sceneTag, beats[3-5]}`, `firstEpisode`, `episodeSeeds[]`, `heartEvents[]` (one per stage 1-4), `dailyGreetings[5]`, `mockLines {happy, shy, annoyed, thoughtful, neutral}`.
2. Register it in `src/data/heroines/index.js` (one import and one array entry, both in the data layer).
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
`{ narration, dialogue:[{who,text}], affectionDelta, sceneTag, moodTag, episodeSummary?, flagsSet?[] }`.
The parser also accepts code fences, trailing commas, bare keys, single quotes, truncated output and plain prose with `名字：台词` lines.

## Mock mode

When `llm.mode` is `auto` (the default) and no `baseUrl` + models are configured, the game uses `llm/mockProvider.js`. Mock mode goes through the same router, parser and engine as live mode. Its replies use each heroine's `mannerisms`, `mockLines`, `catchphrases` and `affectionHints`, so likes produce happy replies with a higher delta and dislikes produce annoyed replies. It also writes episode summaries and seeds. Output is deterministic per (heroine, input, turn number), and about 20% of replies come wrapped in code fences to exercise the parser. Settings shows `MOCK` or `LIVE`. Force mock mode with `llm.mode: 'mock'`.

## Rewarded ads

`economy/ads.js` defines the interface `{ isAvailable(placement), show(placement) -> {rewarded} }`. V1.0 ships `createStubAdsProvider`. To wire the TapTap SDK later, implement the same shape and return it from `createAdsProvider`. Callers stay unchanged.

## Saves and migrations

The current schema is v3 (`core/schema.js`). To evolve it, bump `SAVE_VERSION`, add `MIGRATIONS[SAVE_VERSION - 1] = (data) => newData`, and add a case to `tests/save.test.mjs`.

## Tests

`node tests/run.mjs --repeat 3` (`npm test`) runs every suite three times and compares a SHA-256 signature of the results. The suites cover:

- router fallback order, retries, cooldown, non-retryable errors, provider URL and headers
- parser: valid, fenced, repaired, truncated, salvaged and plain-text inputs
- save migration chain v1->v2->v3, corrupt and newer-version backups
- affection stage thresholds, clamping, likes/dislikes, anti-spam, daily cap, heart events
- the episode summary flow with the mock LLM, infinite seeding, fallbacks, chronicle folding, token budget
- economy: grant, spend, refund, daily reset, ads cap, engine NO_TURNS and refund
- content validation, compliance filters, session timer, gallery completion
- module-graph and static-build checks, and adding a heroine with no engine changes

## Known limits of V1.0

- Portrait and scene images are supplied at packaging time. Until then the UI shows the designed gradient placeholders.
- The TapTap ad SDK and platform moderation API plug in behind the existing interfaces (`ads.js`, the `extraCheck` hook in `filter.js`).
