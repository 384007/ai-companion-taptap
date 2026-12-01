/**
 * AI labelling (owner decision):
 *   1. small UI-level labels only: one "AI 生成内容" line in a corner of the story/chat interface,
 *      the first-open notice (splash) and the store-page declaration
 *   2. no visible AI mark on images (no badge over portraits, covers, gallery tiles or the viewer)
 *   3. implicit metadata stays in served files (the client never re-encodes images) and there is
 *      no in-game image download / export
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { CONFIG } from '../src/config.js';
import { installFakeDom } from './helpers.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const SRC = walk(join(ROOT, 'src')).filter((f) => /\.(js|css)$/.test(f));
const code = (f) => readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

export default [
  ['the UI label is the small text "AI 生成内容", rendered once, in the dialog box corner', async () => {
    assert.equal(CONFIG.compliance.aiLabel, 'AI 生成内容');
    const users = SRC.filter((f) => f.endsWith('.js') && /compliance\.aiLabel/.test(code(f))).map((f) => relative(ROOT, f)).sort();
    assert.deepEqual(users, ['src/ui/screens/gallery.js', 'src/ui/screens/story.js'], 'only the story screen and the recollection replay pass it, to the dialog box');
    for (const f of users) for (const m of code(join(ROOT, f)).matchAll(/compliance\.aiLabel/g)) assert.match(code(join(ROOT, f)).slice(m.index - 40, m.index), /createDialogBox\(\{ aiLabel: cfg\.$/);
    const undo = installFakeDom();
    try {
      const { createDialogBox } = await import('../src/ui/components/beatPlayer.js');
      const d = createDialogBox({ aiLabel: CONFIG.compliance.aiLabel });
      const notes = d.root.children.filter((c) => c.classList.contains('ai-note'));
      assert.equal(notes.length, 1);
      assert.equal(notes[0].textContent, 'AI 生成内容');
    } finally {
      undo();
    }
    const css = readFileSync(join(ROOT, 'src/styles/main.css'), 'utf8');
    const rule = css.match(/\.dialog \.ai-note \{([^}]*)\}/)[1];
    assert.match(rule, /font-size: 10px/);
    assert.match(rule, /position: absolute; right: 14px; top: 7px/);
    return users;
  }],
  ['no visible AI mark on images: no badge class or label over portraits, covers, tiles or the viewer', () => {
    const offenders = SRC.filter((f) => /ai-badge|stage-label/.test(code(f))).map((f) => relative(ROOT, f));
    assert.deepEqual(offenders, []);
    for (const f of ['home', 'select', 'profile', 'storyDetail', 'gallery'].map((n) => join(ROOT, `src/ui/screens/${n}.js`))) {
      assert.ok(!/AI ?生成/.test(code(f)), `${relative(ROOT, f)} hard-codes an AI mark`);
    }
    return 'ok';
  }],
  ['first-open notice and store-page declaration carry the AI disclosure', () => {
    assert.match(code(join(ROOT, 'src/ui/screens/splash.js')), /compliance\.aiDisclaimer/);
    assert.match(CONFIG.compliance.aiDisclaimer, /人工智能生成/);
    assert.match(CONFIG.compliance.storeDeclaration, /人工智能生成/);
    execFileSync(process.execPath, [join(ROOT, 'scripts/build-static.mjs')], { stdio: 'pipe' });
    execFileSync(process.execPath, [join(ROOT, 'scripts/package-taptap.mjs')], { stdio: 'pipe' });
    const manifest = JSON.parse(readFileSync(join(ROOT, 'release/taptap-h5/manifest.json'), 'utf8'));
    assert.equal(manifest.aiContentDeclaration, CONFIG.compliance.storeDeclaration);
    assert.equal(readFileSync(join(ROOT, 'release/taptap-h5/STORE_AI_DECLARATION.txt'), 'utf8').trim(), CONFIG.compliance.storeDeclaration);
    return manifest.aiContentDeclaration;
  }],
  ['no in-game download / export, and images are never re-encoded (metadata labels stay intact)', () => {
    const banned = /toDataURL|toBlob|createObjectURL|\bdownload\s*[:=]|navigator\.share|showSaveFilePicker|drawImage/;
    // voice messages (supplement 4): the voice service may turn a TTS audio blob into an object URL
    // for <audio> playback. That exception covers that one call in that one file; every other
    // banned API stays banned there too.
    const AUDIO_URL_OK = 'src/voice/service.js';
    const scan = (f) => (relative(ROOT, f) === AUDIO_URL_OK ? code(f).replace(/U\.createObjectURL\(blob\)|typeof U\.createObjectURL/g, '') : code(f));
    const offenders = SRC.filter((f) => f.endsWith('.js') && banned.test(scan(f))).map((f) => relative(ROOT, f));
    assert.deepEqual(offenders, []);
    assert.ok(!/<img|Image\(|image\//i.test(code(join(ROOT, AUDIO_URL_OK))), 'the voice service handles audio only');
    const gallery = code(join(ROOT, 'src/ui/screens/gallery.js'));
    assert.match(gallery, /controlslist: 'nodownload/);
    assert.match(gallery, /disablepictureinpicture: true/);
    assert.match(code(join(ROOT, 'src/main.js')), /addEventListener\('contextmenu'/);
    assert.match(readFileSync(join(ROOT, 'src/styles/main.css'), 'utf8'), /img, video \{ -webkit-touch-callout: none;/);
    return 'ok';
  }],
];
