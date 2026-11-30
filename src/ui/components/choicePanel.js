/**
 * Written choice panel (heart events, tension scenes, episode choice points, surprises).
 * Blocking choices replace the input bar until picked; non-blocking ones sit above it and vanish
 * when the player types instead.
 */
import { el } from '../dom.js';

export function createChoicePanel() {
  const prompt = el('div', { class: 'choice-prompt' });
  const list = el('div', { class: 'choice-list', role: 'group' });
  const root = el('div', { class: 'choice-panel hide', 'aria-live': 'polite' }, prompt, list);
  let resolveFn = null;

  function hide() {
    root.classList.add('hide');
    list.replaceChildren();
    const r = resolveFn;
    resolveFn = null;
    r?.(null);
  }

  /** Show a choice; resolves with the picked option id (or null when dismissed). */
  function show(choice) {
    if (resolveFn) hide();
    prompt.textContent = choice.prompt || '';
    root.classList.toggle('blocking', Boolean(choice.blocking));
    root.classList.remove('hide');
    return new Promise((resolve) => {
      resolveFn = resolve;
      list.replaceChildren(
        ...choice.options.map((o, i) =>
          el('button', {
            class: 'choice-btn',
            style: { animationDelay: `${i * 0.08}s` },
            text: o.label,
            on: {
              click: (e) => {
                e.stopPropagation?.();
                const r = resolveFn;
                resolveFn = null;
                root.classList.add('hide');
                list.replaceChildren();
                r?.(o.id);
              },
            },
          }),
        ),
      );
    });
  }

  return { root, show, hide, get open() {
    return Boolean(resolveFn);
  } };
}
