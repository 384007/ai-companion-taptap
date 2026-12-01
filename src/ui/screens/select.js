/**
 * Heroine carousel — secondary tab since V2. Picking a heroine jumps to her (flagship) story;
 * her profile (and character-mode free chat) stays one tap away.
 */
import { el, icon } from '../dom.js';
import { createPortrait } from '../components/portrait.js';
import { createTabs } from '../components/tabs.js';
import { overallCompletion } from '../../story/gallery.js';
import { relationOf } from '../../story/progress.js';

export function selectScreen(ctx) {
  const { cfg, heroines, save } = ctx;
  const stages = cfg.affection.stages;
  const overall = overallCompletion(heroines, save, stages);
  const toStory = (h) => {
    const story = ctx.storyForHeroine(h.id);
    if (ctx.storiesForHeroine(h.id).length > 1) ctx.nav('home', { heroineId: h.id }, { dir: 'fade' }); // several stories / seasons
    else if (story) ctx.nav('storyDetail', { storyId: story.id });
    else ctx.nav('profile', { id: h.id });
  };

  const cards = heroines.map((h) => {
    const rel = relationOf(save, h.id, stages);
    const hs = rel?.thread;
    const aff = rel?.affection ?? 0;
    const st = { stage: rel?.stage || stages[0] };
    const card = el(
      'button',
      { class: 'h-card', 'aria-label': `${h.name}，${h.job}`, on: { click: () => (card.classList.contains('current') ? toStory(h) : card.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })) } },
      createPortrait(h),
      el('div', { class: 'shade' }),
      el('div', { class: 'no', text: `No.${String(h.no).padStart(2, '0')}` }),
      el('div', { class: 'ai-badge', text: cfg.compliance.aiLabel }),
      el(
        'div',
        { class: 'info', style: { textAlign: 'left' } },
        el('div', { class: 'name', text: h.name }),
        el('div', { class: 'meta', text: `${h.age}岁 · ${h.job}${h.city ? ` · ${h.city}` : ''}` }),
        el('div', { class: 'tagline', text: h.tagline }),
        el('div', { class: 'row' }, el('span', { class: hs ? 'chip gold' : 'chip', text: hs ? st.stage.name : '未相遇' }), el('div', { class: 'mini-bar' }, el('i', { style: { width: `${aff}%` } })), el('span', { class: 'faint', style: { fontSize: '11px' }, text: `${aff}` })),
      ),
    );
    return card;
  });

  const dots = el('div', { class: 'dots' }, heroines.map(() => el('i')));
  const track = el('div', { class: 'select-track' }, cards);
  const cta = el('button', { class: 'btn btn-gold', text: '进入她的故事' });
  const profileBtn = el('button', { class: 'btn btn-ghost', text: '档案' });
  let currentIdx = Math.max(0, heroines.findIndex((h) => h.id === save.lastHeroineId));

  function markCurrent(i) {
    currentIdx = i;
    cards.forEach((c, k) => c.classList.toggle('current', k === i));
    [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
    const story = ctx.storyForHeroine(heroines[i].id);
    const n = ctx.storiesForHeroine(heroines[i].id).length;
    cta.textContent = n > 1 ? `${heroines[i].name}的 ${n} 个故事` : story ? `进入《${story.title}》` : `查看 ${heroines[i].name} 的档案`;
  }
  cta.addEventListener('click', () => toStory(heroines[currentIdx]));
  profileBtn.addEventListener('click', () => ctx.nav('profile', { id: heroines[currentIdx].id }));

  let raf = 0;
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const mid = track.scrollLeft + track.clientWidth / 2;
      let best = 0;
      let bestD = Infinity;
      cards.forEach((c, i) => {
        const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
        if (d < bestD) (bestD = d), (best = i);
      });
      if (best !== currentIdx || !cards[best].classList.contains('current')) markCurrent(best);
    });
  });

  const root = el(
    'div',
    { class: `select${save.settings.ambientMotion ? ' alive' : ''}` },
    el(
      'div',
      { class: 'header' },
      el('div', { class: 'grow' }, el('div', { class: 'h-title', text: '选择你的心动对象' }), el('div', { class: 'h-sub', text: `回忆收集 ${overall.got}/${overall.total} · ${overall.pct}%` })),
      el('button', { class: 'icon-btn', 'aria-label': '回忆相册', html: '', on: { click: () => ctx.nav('gallery', { id: heroines[currentIdx].id, from: 'select' }) } }, icon('gallery')),
      el('button', { class: 'icon-btn', 'aria-label': '设置', on: { click: () => ctx.nav('settings', { from: 'select' }) } }, icon('gear')),
    ),
    createTabs(ctx, 'select'),
    track,
    dots,
    el('div', { class: 'select-foot' }, profileBtn, cta),
  );

  return {
    el: root,
    onEnter() {
      markCurrent(currentIdx);
      const c = cards[currentIdx];
      track.scrollLeft = c.offsetLeft - (track.clientWidth - c.offsetWidth) / 2;
    },
  };
}
