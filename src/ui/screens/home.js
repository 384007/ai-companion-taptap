/**
 * Home = story shelf. One cover card per registered story (count comes from the registry, never
 * hard-coded): cover, title, one-line hook, tags, heroine name and progress state.
 */
import { el, icon } from '../dom.js';
import { createPortrait } from '../components/portrait.js';
import { createTabs } from '../components/tabs.js';
import { storyProgress } from '../../story/progress.js';
import { overallCompletion } from '../../story/gallery.js';

export function storyCard(ctx, story, { onOpen } = {}) {
  const { cfg, save } = ctx;
  const h = ctx.getHeroine(story.heroineId);
  const prog = storyProgress(save, story, cfg.affection.stages);
  const state = { new: '未开始', setup: '待开启', playing: '进行中' }[prog.state];
  return el(
    'button',
    { class: `story-card st-${prog.state}`, 'aria-label': `${story.title}，${h.name}，${state}`, on: { click: () => onOpen?.(story) } },
    el('div', { class: 'cover' }, createPortrait(h, { srcs: [story.cover, h.portrait, h.portraitFallback] }), el('div', { class: 'shade' }), el('div', { class: 'ai-badge', text: cfg.compliance.aiLabel }), el('span', { class: `state chip${prog.state === 'playing' ? ' gold' : ''}`, text: state })),
    el(
      'div',
      { class: 'meta' },
      el('div', { class: 'title serif', text: story.title }),
      el('div', { class: 'hook', text: story.hook }),
      el('div', { class: 'tags' }, (story.tags || []).slice(0, 3).map((t) => el('span', { class: 'tag', text: t }))),
      el(
        'div',
        { class: 'foot' },
        el('span', { class: 'who', text: `${h.name} · ${h.job}` }),
        prog.state === 'playing'
          ? el('span', { class: 'prog' }, el('span', { class: 'gold-2', text: prog.label }), el('span', { class: 'mini-bar' }, el('i', { style: { width: `${prog.affection}%` } })))
          : el('span', { class: 'prog faint', text: prog.state === 'setup' ? '身份已设定 · 序章未读' : '点击查看故事' }),
      ),
    ),
  );
}

export function homeScreen(ctx) {
  const { cfg, save } = ctx;
  const stories = ctx.stories;
  const overall = overallCompletion(ctx.heroines, save, cfg.affection.stages);
  const open = (s) => ctx.nav('storyDetail', { storyId: s.id });

  const last = ctx.getStory(save.lastStoryId);
  const cont = last && save.stories?.[last.id]?.openingSeen
    ? el(
        'button',
        { class: 'continue glass', on: { click: () => ctx.nav('story', { id: last.heroineId, storyId: last.id }, { dir: 'fade' }) } },
        el('div', { class: 'k eyebrow', text: 'CONTINUE' }),
        el('div', { class: 't serif', text: `继续《${last.title}》` }),
        el('div', { class: 's faint', text: storyProgress(save, last, cfg.affection.stages).label }),
        icon('play', 'go'),
      )
    : null;

  const root = el(
    'div',
    { class: 'home' },
    el(
      'div',
      { class: 'header' },
      el('div', { class: 'grow' }, el('div', { class: 'h-title', text: cfg.app.title }), el('div', { class: 'h-sub', text: `${stories.length} 个故事 · 回忆收集 ${overall.pct}%` })),
      el('button', { class: 'icon-btn', 'aria-label': '回忆相册', on: { click: () => ctx.nav('gallery', { from: 'home' }) } }, icon('gallery')),
      el('button', { class: 'icon-btn', 'aria-label': '设置', on: { click: () => ctx.nav('settings', { from: 'home' }) } }, icon('gear')),
    ),
    createTabs(ctx, 'home'),
    el('div', { class: 'scroll shelf', style: { flex: '1' } }, cont, el('div', { class: 'shelf-grid' }, stories.map((s) => storyCard(ctx, s, { onOpen: open })))),
  );
  return { el: root };
}
