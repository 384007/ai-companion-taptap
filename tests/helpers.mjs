import { buildConfig } from '../src/config.js';
import { createDefaultSave } from '../src/core/schema.js';
import { createWallet } from '../src/economy/wallet.js';
import { createFilters } from '../src/compliance/filter.js';
import { createStoryEngine } from '../src/story/engine.js';
import { createLLM } from '../src/llm/index.js';
import { HEROINES } from '../src/data/heroines/index.js';
import { STORIES } from '../src/data/stories/index.js';
import { createRegistry } from '../src/story/registry.js';
import { createSocialSystem } from '../src/story/social.js';
import { SOCIAL_CIRCLE } from '../src/data/social.js';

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

/** Registry of the shipped content (bundled heroines + stories, no remote). */
export function bundledRegistry(opts = {}) {
  return createRegistry({ heroines: HEROINES, stories: STORIES, stageCount: 5, ...opts });
}

/** Full engine in mock mode (or with a custom llm). */
export function makeEngine({ cfg = testConfig(), llm, now = makeClock(), turns, registry = bundledRegistry(), getMedia, chatPhotos, social = null } = {}) {
  const wallet = createWallet(cfg.economy, { now });
  const filters = createFilters(cfg.compliance);
  const theLlm = llm || createLLM(cfg, { mockLatencyMs: 0 });
  // social: true -> the shipped social circle (supplement 6); an object -> that system; null -> off
  const sys = social === true ? makeSocial({ cfg, registry, now }) : social;
  const engine = createStoryEngine({ cfg, llm: theLlm, wallet, turns, filters, getHeroine: registry.getHeroine, getStory: registry.getStory, now, getMedia, chatPhotos, social: sys });
  const save = createDefaultSave(now());
  return { cfg, wallet, filters, engine, save, now, llm: theLlm, registry, social: sys };
}

/** The social system over the shipped circle (data/social.js) and a registry. */
export function makeSocial({ cfg = testConfig(), registry = bundledRegistry(), now = makeClock(), packs = [SOCIAL_CIRCLE] } = {}) {
  return createSocialSystem({ cfg: cfg.social, packs, heroines: registry.heroines, getHeroine: registry.getHeroine, stages: cfg.affection.stages, affectionCfg: cfg.affection, now });
}

/** Manually driven setTimeout/clearTimeout for debounce tests. */
export function makeTimers() {
  let seq = 0;
  const pending = new Map();
  return {
    setTimeout: (fn, ms) => (pending.set(++seq, { fn, ms }), seq),
    clearTimeout: (id) => pending.delete(id),
    get pending() {
      return pending.size;
    },
    runAll() {
      const list = [...pending.values()];
      pending.clear();
      for (const t of list) t.fn();
      return list.length;
    },
  };
}

/** fetch stub: handler(url, init) -> { status, body, headers }. Records every call. */
export function fakeFetch(handler) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : undefined });
    const r = await handler(url, init, calls);
    if (r instanceof Error) throw r;
    const text = r.body === undefined ? '' : typeof r.body === 'string' ? r.body : JSON.stringify(r.body);
    const headers = r.headers || {};
    return { status: r.status ?? 200, ok: (r.status ?? 200) < 400, headers: { get: (k) => headers[k] ?? headers[k.toLowerCase()] ?? null }, text: async () => text, json: async () => JSON.parse(text) };
  };
  fn.calls = calls;
  return fn;
}

/**
 * Minimal DOM for component tests (el() helper + click dispatch). Returns an uninstall function.
 * Only what ui/dom.js and the chip component use: createElement, createTextNode, Node.
 */
export function installFakeDom() {
  class FakeNode {
    constructor(tag) {
      this.tagName = String(tag).toUpperCase();
      this.children = [];
      this.attributes = {};
      this.listeners = {};
      this.dataset = {};
      this.style = { setProperty() {} };
      this.parentNode = null;
      this.disabled = false;
      this._text = '';
      const set = new Set();
      this.classList = {
        add: (...c) => c.forEach((x) => set.add(x)),
        remove: (...c) => c.forEach((x) => set.delete(x)),
        toggle: (c, force) => {
          const on = force === undefined ? !set.has(c) : Boolean(force);
          if (on) set.add(c);
          else set.delete(c);
          return on;
        },
        contains: (c) => set.has(c),
        _set: set,
      };
    }
    get className() {
      return [...this.classList._set].join(' ');
    }
    set className(v) {
      this.classList._set.clear();
      for (const c of String(v).split(/\s+/).filter(Boolean)) this.classList._set.add(c);
    }
    get textContent() {
      return this._text + this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) {
      this.children = [];
      this._text = String(v);
    }
    setAttribute(k, v) {
      this.attributes[k] = String(v);
    }
    getAttribute(k) {
      return this.attributes[k] ?? null;
    }
    append(...nodes) {
      for (const n of nodes) {
        n.parentNode = this;
        this.children.push(n);
      }
    }
    replaceChildren(...nodes) {
      this.children = [];
      this._text = '';
      this.append(...nodes);
    }
    insertBefore(n, ref) {
      n.parentNode = this;
      const i = ref ? this.children.indexOf(ref) : -1;
      if (i < 0) this.children.push(n);
      else this.children.splice(i, 0, n);
    }
    remove() {
      if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((c) => c !== this);
      this.parentNode = null;
    }
    addEventListener(type, fn) {
      (this.listeners[type] ||= []).push(fn);
    }
    click() {
      if (this.disabled) return;
      for (const fn of this.listeners.click || []) fn({ type: 'click', target: this, stopPropagation() {} });
    }
  }
  const prev = { Node: globalThis.Node, document: globalThis.document };
  globalThis.Node = FakeNode;
  globalThis.document = { createElement: (t) => new FakeNode(t), createTextNode: (t) => Object.assign(new FakeNode('#text'), { _text: String(t) }) };
  return () => {
    if (prev.Node === undefined) delete globalThis.Node;
    else globalThis.Node = prev.Node;
    if (prev.document === undefined) delete globalThis.document;
    else globalThis.document = prev.document;
  };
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
