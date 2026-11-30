/**
 * Static build + module-graph checks. These stand in for browser E2E where no browser is available:
 * every relative import resolves, every named import is exported, the static build produces a
 * relative-path TapTap package, no external hosts are referenced, and the title is consistent.
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src');

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const jsFiles = walk(SRC).filter((f) => f.endsWith('.js'));
const IMPORT_RE = /import\s+(?:([\w*\s{},]+)\s+from\s+)?['"]([^'"]+)['"]/g;

function namedImports(clause) {
  const m = clause?.match(/\{([^}]*)\}/);
  if (!m) return [];
  return m[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean);
}

export default [
  ['every relative import in src/ resolves to a file (no bare/package imports)', () => {
    const problems = [];
    for (const f of jsFiles) {
      for (const [, , spec] of readFileSync(f, 'utf8').matchAll(IMPORT_RE)) {
        if (!spec.startsWith('.')) problems.push(`${relative(ROOT, f)} imports bare "${spec}"`);
        else if (!existsSync(join(dirname(f), spec))) problems.push(`${relative(ROOT, f)} -> missing ${spec}`);
      }
    }
    assert.deepEqual(problems, []);
    return jsFiles.length;
  }],
  ['every named import is actually exported by its target module (module graph links)', async () => {
    const problems = [];
    for (const f of jsFiles) {
      for (const [, clause, spec] of readFileSync(f, 'utf8').matchAll(IMPORT_RE)) {
        const names = namedImports(clause);
        if (!names.length) continue;
        const target = await import(pathToFileURL(join(dirname(f), spec)).href);
        for (const n of names) if (!(n in target)) problems.push(`${relative(ROOT, f)}: "${n}" not exported by ${spec}`);
      }
    }
    assert.deepEqual(problems, []);
    return 'linked';
  }],
  ['all UI modules load in Node without touching the DOM at import time', async () => {
    const ui = jsFiles.filter((f) => f.includes(`${join('src', 'ui')}`));
    for (const f of ui) await import(pathToFileURL(f).href);
    return ui.map((f) => relative(SRC, f)).sort();
  }],
  ['portrait fallback: first loadable image wins, all-missing yields null (placeholder stays)', async () => {
    const ok = new Set(['assets/heroines/char-02.webp']);
    globalThis.Image = class {
      set src(v) {
        this.naturalWidth = ok.has(v) ? 100 : 0;
        queueMicrotask(() => (ok.has(v) ? this.onload() : this.onerror()));
      }
    };
    const { firstLoadable, initials } = await import('../src/ui/components/portrait.js');
    assert.equal(await firstLoadable(['assets/heroines/char-02-h1.webp', 'assets/heroines/char-02.webp']), 'assets/heroines/char-02.webp');
    assert.equal(await firstLoadable(['assets/heroines/char-01.webp', 'assets/heroines/char-01-h1.webp']), null);
    assert.equal(initials({ pinyin: 'Gu Wanqing' }), 'G · W');
    delete globalThis.Image;
    return 'ok';
  }],
  ['no network endpoints outside config.js; provider URL comes from config', () => {
    const offenders = [];
    for (const f of jsFiles) {
      if (f.endsWith(join('src', 'config.js'))) continue;
      const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      if (/https?:\/\//.test(code.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''))) offenders.push(relative(ROOT, f));
    }
    assert.deepEqual(offenders, []);
    return 'ok';
  }],
  ['title is 恋爱练习生 everywhere; placeholder title fully removed', () => {
    const files = [...walk(SRC), join(ROOT, 'index.html'), join(ROOT, 'README.md'), join(ROOT, 'package.json'), ...walk(join(ROOT, 'public')), ...walk(join(ROOT, 'scripts'))];
    const placeholder = ['心动', '信号'].join(''); // split so this test file itself does not match
    const left = files.filter((f) => existsSync(f) && readFileSync(f, 'utf8').includes(placeholder)).map((f) => relative(ROOT, f));
    assert.deepEqual(left, []);
    assert.match(readFileSync(join(ROOT, 'index.html'), 'utf8'), /<title>恋爱练习生<\/title>/);
    return 'ok';
  }],
  ['static build -> release/taptap-h5/game/index.html with relative paths only', () => {
    execFileSync(process.execPath, [join(ROOT, 'scripts/build-static.mjs')], { stdio: 'pipe' });
    execFileSync(process.execPath, [join(ROOT, 'scripts/package-taptap.mjs')], { stdio: 'pipe' });
    const game = join(ROOT, 'release', 'taptap-h5', 'game');
    const html = readFileSync(join(game, 'index.html'), 'utf8');
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(refs.length >= 3);
    for (const r of refs) {
      assert.ok(r.startsWith('./'), `non-relative ref ${r}`);
      assert.ok(existsSync(join(game, r)), `missing ${r}`);
    }
    for (const f of ['src/main.js', 'src/config.js', 'runtime-config.js', 'assets/heroines/README.md']) assert.ok(existsSync(join(game, f)), f);
    const manifest = JSON.parse(readFileSync(join(ROOT, 'release', 'taptap-h5', 'manifest.json'), 'utf8'));
    assert.equal(manifest.entry, 'game/index.html');
    assert.equal(manifest.name, '恋爱练习生');
    return refs;
  }],
];
