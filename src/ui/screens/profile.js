import { el, icon } from '../dom.js';
import { createPortrait } from '../components/portrait.js';
import { stageInfo } from '../../story/affection.js';
import { heroineCompletion, heroineUnlocks } from '../../story/gallery.js';
import { relationOf } from '../../story/progress.js';

/**
 * Heroine profile. Two ways to play her: her story (story mode, primary) and character-mode free
 * chat (the V1 experience, its own thread). Affection shown is the closest relationship of the two.
 */
export function profileScreen(ctx, { id, from, storyId }) {
  const { cfg, save } = ctx;
  const h = ctx.getHeroine(id);
  const hs = save.heroines[id]; // character-mode thread
  const stages = cfg.affection.stages;
  const rel = relationOf(save, id, stages);
  const aff = rel?.affection ?? 0;
  const st = stageInfo(aff, stages);
  const comp = heroineCompletion(h, heroineUnlocks(save, id), stages);
  const revealed = stageInfo(aff, stages).index >= 1;
  const story = ctx.getStory(storyId) || ctx.storyForHeroine(id);
  const back = () => (from === 'storyDetail' && storyId ? ctx.nav('storyDetail', { storyId }, { dir: 'back' }) : from === 'story' && storyId ? ctx.nav('story', { id, storyId }, { dir: 'back' }) : ctx.nav('select', {}, { dir: 'back' }));

  const track = el('div', { class: 'stage-track' }, el('div', { class: 'bar' }, el('i', { style: { width: '0%' } })), stages.map((s) => el('div', { class: `mark${aff >= s.min ? ' on' : ''}`, style: { left: `${Math.min(97, Math.max(3, s.min))}%` }, text: s.name })));

  const root = el(
    'div',
    { class: `profile${save.settings.ambientMotion ? ' alive' : ''}` },
    el('div', { class: 'scroll', style: { flex: '1' } },
      el(
        'div',
        { class: 'hero' },
        createPortrait(h),
        el('div', { class: 'shade' }),
        el('div', { class: 'header' }, el('button', { class: 'icon-btn', 'aria-label': '返回', on: { click: back } }, icon('back')), el('div', { class: 'grow' })),
        el('div', { class: 'ai-badge', text: cfg.compliance.aiLabel }),
        el(
          'div',
          { class: 'id' },
          el('div', { class: 'eyebrow', text: `No.${String(h.no).padStart(2, '0')} · ${h.pinyin}` }),
          el('div', { class: 'title-l', style: { marginTop: '6px' }, text: h.name }),
          el('div', { class: 'muted', style: { marginTop: '4px', fontSize: '13px', letterSpacing: '.08em' }, text: `${h.age}岁 · ${h.job}${h.city ? ` · ${h.city}` : ''}` }),
        ),
      ),
      el(
        'div',
        { class: 'body' },
        el('div', { class: 'serif', style: { color: 'var(--gold-2)', fontSize: '15px', lineHeight: '1.7' }, text: `“${h.tagline}”` }),
        el('div', { class: 'tags' }, h.personality.map((p) => el('span', { class: 'chip', text: p }))),
        el('p', { class: 'desc', text: h.summary }),
        el('div', { class: 'sec-title', text: '好 感' }),
        el('div', { style: { display: 'flex', justifyContent: 'space-between', fontSize: '13px' } }, el('span', { class: 'serif', style: { color: 'var(--gold-2)', letterSpacing: '.2em' }, text: rel ? st.stage.name : '未相遇' }), el('span', { class: 'faint', text: `${aff} / ${cfg.affection.max}` })),
        track,
        el('div', { class: 'sec-title', text: '档 案' }),
        el(
          'dl',
          { class: 'kv' },
          el('dt', { text: '喜欢' }),
          el('dd', { text: h.likes.join('、') }),
          el('dt', { text: '雷区' }),
          el('dd', { text: revealed ? h.dislikes.join('、') : '？？？（关系达到「熟悉」后解锁）' }),
          el('dt', { text: '心愿' }),
          el('dd', { text: revealed ? h.goal : '？？？' }),
          el('dt', { text: '说话' }),
          el('dd', { text: h.voice.catchphrases.map((c) => `“${c}”`).join(' ') }),
        ),
        el('div', { class: 'sec-title', text: '回 忆' }),
        el('div', { style: { display: 'flex', alignItems: 'center', gap: '12px', fontSize: '13px' } }, el('div', { class: 'mini-bar' }, el('i', { style: { width: `${comp.pct}%` } })), el('span', { class: 'muted', text: `${comp.got}/${comp.total} · ${comp.pct}%` })),
        story ? el('div', { class: 'faint', style: { marginTop: '18px', fontSize: '12px', lineHeight: '1.8' }, text: save.stories?.[story.id]?.openingSeen ? `故事《${story.title}》：第${save.stories[story.id].episode.index}话「${save.stories[story.id].episode.title}」 · 好感 ${save.stories[story.id].affection}` : `故事《${story.title}》：未开始` }) : null,
        el('div', { class: 'faint', style: { marginTop: '4px', fontSize: '12px', lineHeight: '1.8' }, text: hs?.openingSeen ? `自由聊天：第${hs.episode.index}话「${hs.episode.title}」 · 好感 ${hs.affection} · 共 ${hs.stats.totalTurns} 次对话` : '自由聊天：角色模式，不带故事设定，直接和她聊天' }),
      ),
    ),
    el(
      'div',
      { class: 'cta' },
      el('button', { class: 'btn btn-ghost', 'aria-label': '回忆相册', on: { click: () => ctx.nav('gallery', { id, from: 'profile' }) } }, icon('gallery')),
      el('button', { class: 'btn btn-ghost', 'aria-label': '自由聊天（角色模式）', on: { click: () => ctx.nav('story', { id }, { dir: 'fade' }) } }, hs?.openingSeen ? '继续聊天' : '自由聊天'),
      story ? el('button', { class: 'btn btn-gold', on: { click: () => ctx.nav('storyDetail', { storyId: story.id }) } }, '她的故事') : null,
    ),
  );

  return {
    el: root,
    onEnter() {
      setTimeout(() => (track.querySelector('.bar > i').style.width = `${aff}%`), 200);
    },
  };
}
