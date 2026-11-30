/** Primary navigation tabs: 故事 (story shelf, home) and 角色 (heroine carousel). */
import { el } from '../dom.js';

export const TABS = [
  { id: 'home', label: '故事', sub: 'STORIES' },
  { id: 'select', label: '角色', sub: 'CHARACTERS' },
];

export function createTabs(ctx, active) {
  return el(
    'div',
    { class: 'tabs', role: 'tablist' },
    TABS.map((t) =>
      el('button', {
        class: `tab${t.id === active ? ' on' : ''}`,
        role: 'tab',
        'aria-selected': String(t.id === active),
        text: t.label,
        on: { click: () => t.id !== active && ctx.nav(t.id, {}, { dir: 'fade' }) },
      }),
    ),
  );
}
