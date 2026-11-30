import { buildConfig } from '../src/config.js';
import { createDefaultSave } from '../src/core/schema.js';
import { createWallet } from '../src/economy/wallet.js';
import { createFilters } from '../src/compliance/filter.js';
import { createStoryEngine } from '../src/story/engine.js';
import { createLLM } from '../src/llm/index.js';
import { getHeroine } from '../src/data/heroines/index.js';

export const T0 = new Date(2026, 10, 30, 10, 0, 0).getTime(); // local 2026-11-30 10:00
export const DAY = 24 * 3600 * 1000;

export function makeClock(start = T0) {
  let t = start;
  const now = () => t;
  now.advance = (ms) => (t += ms);
  now.set = (v) => (t = v);
  return now;
}

export function testConfig(over = {}) {
  return buildConfig({ llm: { mode: 'mock', mockLatencyMs: 0, retryDelayMs: 0 }, ...over });
}

/** Full engine in mock mode (or with a custom llm). */
export function makeEngine({ cfg = testConfig(), llm, now = makeClock() } = {}) {
  const wallet = createWallet(cfg.economy, { now });
  const filters = createFilters(cfg.compliance);
  const theLlm = llm || createLLM(cfg, { mockLatencyMs: 0 });
  const engine = createStoryEngine({ cfg, llm: theLlm, wallet, filters, getHeroine, now });
  const save = createDefaultSave(now());
  return { cfg, wallet, filters, engine, save, now, llm: theLlm };
}

/** LLM stub returning scripted raw strings by request kind. */
export function scriptedLLM(handlers) {
  const calls = [];
  return {
    mode: 'scripted',
    calls,
    async ask(messages, meta) {
      calls.push({ kind: meta?.kind, messages });
      const h = handlers[meta?.kind] ?? handlers.default;
      if (typeof h === 'function') return h(meta, messages, calls);
      if (h instanceof Error) throw h;
      return h;
    },
  };
}
