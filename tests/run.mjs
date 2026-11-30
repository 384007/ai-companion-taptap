#!/usr/bin/env node
/**
 * Zero-dependency self-test runner.
 *   node tests/run.mjs            -> run once
 *   node tests/run.mjs --repeat 3 -> run N times and assert identical results (determinism check)
 * Each test file default-exports [[name, async fn], ...]. A test may return a value; it becomes part
 * of the run signature, so non-deterministic behaviour across repeats fails the suite.
 */
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const repeat = Number(args[args.indexOf('--repeat') + 1]) || 1;
const filter = args.find((a) => !a.startsWith('--') && isNaN(Number(a)));

const files = readdirSync(here).filter((f) => f.endsWith('.test.mjs') && (!filter || f.includes(filter))).sort();
const suites = [];
for (const f of files) suites.push({ file: f, tests: (await import(pathToFileURL(join(here, f)).href)).default });

const silence = () => {
  const orig = { warn: console.warn, error: console.error };
  console.warn = () => {};
  console.error = () => {};
  return () => Object.assign(console, orig);
};

async function runOnce(round) {
  let pass = 0;
  let fail = 0;
  const sig = [];
  for (const { file, tests } of suites) {
    if (round === 1) console.log(`\n${file}`);
    for (const [name, fn] of tests) {
      const restore = silence();
      try {
        const out = await fn();
        restore();
        pass++;
        sig.push(`${file}::${name}::ok::${JSON.stringify(out ?? null)}`);
        if (round === 1) console.log(`  ✓ ${name}`);
      } catch (err) {
        restore();
        fail++;
        sig.push(`${file}::${name}::FAIL`);
        console.log(`  ✗ ${name}\n      ${err?.stack?.split('\n').slice(0, 3).join('\n      ')}`);
      }
    }
  }
  const digest = createHash('sha256').update(sig.join('\n')).digest('hex').slice(0, 16);
  return { pass, fail, digest };
}

const results = [];
for (let r = 1; r <= repeat; r++) {
  const res = await runOnce(r);
  results.push(res);
  console.log(`\nrun ${r}/${repeat}: ${res.pass} passed, ${res.fail} failed, signature ${res.digest}`);
}
const identical = results.every((r) => r.digest === results[0].digest);
if (repeat > 1) console.log(identical ? `\nAll ${repeat} runs identical.` : '\nRuns DIFFER — non-deterministic behaviour detected.');
process.exit(results.some((r) => r.fail) || !identical ? 1 : 0);
