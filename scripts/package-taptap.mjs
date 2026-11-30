#!/usr/bin/env node
/**
 * Packages dist/ into the TapTap H5 layout:
 *   release/taptap-h5/game/index.html (+ all assets, relative paths)
 * and verifies that no absolute URLs or external hosts leaked into the HTML.
 */
import { cpSync, rmSync, mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const out = join(root, 'release', 'taptap-h5');
const game = join(out, 'game');

if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/index.html not found — run a build first');
  process.exit(1);
}
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const bad = [...html.matchAll(/(?:src|href)="(\/[^"]*|https?:\/\/[^"]*)"/g)].map((m) => m[1]);
if (bad.length) {
  console.error('Absolute or external references found in index.html:', bad);
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(game, { recursive: true });
cpSync(dist, game, { recursive: true });
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
writeFileSync(join(out, 'manifest.json'), JSON.stringify({ name: '恋爱练习生', version: pkg.version, entry: 'game/index.html', orientation: 'portrait', builtAt: new Date().toISOString() }, null, 2));
console.log('TapTap H5 package ->', game);
