/**
 * Home = story shelf. One cover card per registered story (count comes from the registry, never
 * hard-coded): cover, title, one-line hook, tags, heroine name and progress state.
 */
import { el, icon } from '../dom.js';
import { createPortrait } from '../components/portrait.js';
import { createTabs } from '../components/tabs.js';
import { storyProgress } from '../../story/progress.js';
import { overallCompletion } from '../../story/gallery.js';
import { storyCompletion } from '../../story/completion.js';
import { checkIn, checkinPreview } from '../../economy/checkin.js';
import { toast } from '../components/overlays.js';
import { shelfGroups, shelfFilters, seasonLabel } from '../../story/shelf.js';

export function storyCard(ctx, story, { onOpen } = {}) {
  const { cfg, save } = ctx;
  const h = ctx.getHeroine(story.heroineId);
  const prog = storyProgress(save, story, cfg.affection.stages);
  const comp = storyCompletion(save, story, h);
  const state = comp.cleared ? '已通关' : { new: '未开始', setup: '待开启', playing: '进行中' }[prog.state];
  return el(
    'button',
    { class: `story-card st-${prog.state}`, 'aria-label': `${story.title}，${h.name}，${state}`, on: { click: () => onOpen?.(story) } },
    el('div', { class: 'cover' }, createPortrait(h, { srcs: [story.cover, h.portrait, h.portraitFallback] }), el('div', { class: 'shade' }), el('div', { class: 'ai-badge', text: cfg.compliance.aiLabel }), el('span', { class: `state chip${prog.state === 'playing' || comp.cleared ? ' gold' : ''}`, text: state }), prog.state !== 'new' ? el('span', { class: 'comp', text: `${comp.pct}%` }) : null),
    el(
      'div',
      { class: 'meta' },
      el('div', { class: 'title serif' }, story.title, seasonLabel(story) ? el('span', { class: 'season-tag', text: seasonLabel(story) }) : null),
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

/**
 * Home = story shelf, grouped by heroine. "全部" shows one section per heroine (a horizontal row
 * when she has several stories / seasons); a heroine chip filters to her stories as a list.
 */
export function homeScreen(ctx, params = {}) {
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

  // daily check-in: a reason to come back tomorrow
  const pre = checkinPreview(save, cfg.economy);
  const checkBtn = el('button', { class: `checkin glass${pre.done ? ' done' : ''}` });
  const renderCheck = (p) =>
    checkBtn.replaceChildren(
      el('div', { class: 'k eyebrow', text: p.done ? `连续签到 ${p.streak} 天` : `签到 · 第 ${p.streak} 天` }),
      el('div', { class: 't', text: p.done ? `今日已签到 · 明天 +${p.tomorrow} 次` : `领取 +${p.reward} 次对话机会` }),
    );
  renderCheck(pre);
  checkBtn.addEventListener('click', () => {
    const r = checkIn(save, cfg.economy);
    if (!r.ok) return toast(`今天已经签到过了，明天再来领 +${r.tomorrow} 次`);
    ctx.persist();
    toast(el('span', {}, '签到成功 · 获得 ', el('b', { text: `${r.granted}` }), ` 次 · 连续 ${r.streak} 天`));
    checkBtn.classList.add('done');
    renderCheck(checkinPreview(save, cfg.economy));
  });

  // grouping + heroine filter
  let filter = ctx.getHeroine(params.heroineId) ? params.heroineId : null;
  const filters = shelfFilters(stories, ctx.heroines);
  const filterBar = el('div', { class: 'shelf-filters', role: 'tablist' });
  const shelfBody = el('div', { class: 'shelf-grid' });
  const avatar = (h) => el('div', { class: 'av' }, createPortrait(h, { small: true, srcs: [h.avatar, h.portrait, h.portraitFallback] }));
  function renderShelf() {
    filterBar.replaceChildren(
      ...[{ id: null, name: '全部', count: stories.length }, ...filters].map((f) =>
        el('button', { class: `chip${f.id === filter ? ' on' : ''}`, role: 'tab', 'aria-selected': String(f.id === filter), text: f.id ? `${f.name} ${f.count}` : `全部 ${f.count}`, on: { click: () => ((filter = f.id), renderShelf()) } }),
      ),
    );
    const groups = shelfGroups(stories, ctx.heroines, { heroineId: filter });
    shelfBody.replaceChildren(
      ...groups.map((g) => {
        const many = g.stories.length > 1;
        const cards = g.stories.map((st) => storyCard(ctx, st, { onOpen: open }));
        return el(
          'section',
          { class: 'shelf-group' },
          el('div', { class: 'g-head' }, avatar(g.heroine), el('div', {}, el('div', { class: 'nm', text: g.heroine.name }), el('div', { class: 'ct', text: `${g.stories.length} 个故事` })), many && !filter ? el('button', { class: 'more', text: '全部 ›', on: { click: () => ((filter = g.heroine.id), renderShelf()) } }) : null),
          many && !filter ? el('div', { class: 'shelf-row' }, cards) : el('div', { class: 'shelf-grid' }, cards),
        );
      }),
    );
  }
  renderShelf();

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
    filterBar,
    el('div', { class: 'scroll shelf', style: { flex: '1' } }, checkBtn, cont, shelfBody),
  );
  return { el: root };
}
