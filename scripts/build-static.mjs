#!/usr/bin/env node
/**
 * Zero-dependency fallback build (no Vite needed). The source is plain browser ES modules with
 * relative imports only, so it runs unbundled: this copies index.html + src/ + public/ into dist/.
 * Use `npm run build` (Vite, bundled + minified) for production; this is for offline/CI environments.
 */
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(join(root, 'index.html'), join(dist, 'index.html'));
cpSync(join(root, 'src'), join(dist, 'src'), { recursive: true });
if (existsSync(join(root, 'public'))) cpSync(join(root, 'public'), dist, { recursive: true });
console.log('static build ->', dist);
