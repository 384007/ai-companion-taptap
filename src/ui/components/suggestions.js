/**
 * Suggested-reply chips shown above the story input. Tapping a chip sends its text as the
 * player's turn through the same send path as typed input.
 *
 * createSuggestionController holds the logic (DOM-free, unit-tested); createSuggestionChips is the
 * thin DOM wrapper the story screen mounts.
 */
import { el } from '../dom.js';

export function createSuggestionController({ onSend, onChange, max = 3 }) {
  let items = [];
  let enabled = true;
  const emit = () => onChange?.({ items: [...items], enabled });
  return {
    get items() {
      return [...items];
    },
    get enabled() {
      return enabled;
    },
    set(list) {
      items = [...new Set((list || []).map((x) => String(x ?? '').trim()).filter(Boolean))].slice(0, max);
      emit();
    },
    clear() {
      items = [];
      emit();
    },
    setEnabled(v) {
      enabled = Boolean(v);
      emit();
    },
    /** Send chip `i`. Returns the sent text, or null when disabled / out of range. */
    pick(i) {
      if (!enabled || !items[i]) return null;
      const text = items[i];
      items = [];
      emit();
      onSend(text);
      return text;
    },
  };
}

export function createSuggestionChips({ onSend, max = 3, label = '你可以说' }) {
  const list = el('div', { class: 'sugg-list', role: 'list' });
  const root = el('div', { class: 'sugg hide', 'aria-label': label }, list);
  const ctl = createSuggestionController({
    onSend,
    max,
    onChange: ({ items, enabled }) => {
      list.replaceChildren(
        ...items.map((t, i) => {
          const b = el('button', { class: 'sugg-chip', role: 'listitem', text: t, 'aria-label': `发送：${t}` });
          b.disabled = !enabled;
          b.addEventListener('click', (e) => {
            e.stopPropagation?.();
            ctl.pick(i);
          });
          return b;
        }),
      );
      root.classList.toggle('hide', items.length === 0);
      root.classList.toggle('locked', !enabled);
    },
  });
  return { root, set: ctl.set, clear: ctl.clear, setEnabled: ctl.setEnabled, pick: ctl.pick, get items() { return ctl.items; } };
}
