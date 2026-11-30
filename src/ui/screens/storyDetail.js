/**
 * Story detail: cover, full synopsis, world notes, the cast (heroine profile summary), the
 * affection-stage explainer and the start / continue button.
 * Start -> identity setup (first time) -> story screen (prologue, then free play).
 */
import { el, icon } from '../dom.js';
import { createPortrait } from '../components/portrait.js';
import { storyProgress } from '../../story/progress.js';
import { resolveIdentity } from '../../story/identity.js';

export function storyDetailScreen(ctx, { storyId }) {
  const { cfg, save } = ctx;
  const story = ctx.getStory(storyId);
  const h = ctx.getHeroine(story.heroineId);
  const stages = cfg.affection.stages;
  const prog = storyProgress(save, story, stages);
  const thread = save.stories?.[story.id];
  const who = thread?.identity ? resolveIdentity(story, thread.identity) : null;

  const start = () => {
    if (!thread?.identity) return ctx.nav('identity', { storyId: story.id });
    ctx.nav('story', { id: h.id, storyId: story.id }, { dir: 'fade' });
  };
  const back = () => ctx.nav('home', {}, { dir: 'back' });

  const stageList = el(
    'ol',
    { class: 'stage-explain' },
    stages.map((s, i) =>
      el(
        'li',
        { class: prog.thread && prog.affection >= s.min ? 'on' : '' },
        el('div', { class: 'nm serif', text: s.name }),
        el('div', { class: 'th faint', text: `好感 ${s.min}+` }),
        el('div', { class: 'ds', text: s.desc || '' }),
        i > 0 ? el('div', { class: 'ev faint', text: `解锁心动事件「${h.heartEvents?.find((e) => e.stage === i)?.title || '？'}」` }) : null,
      ),
    ),
  );

  const root = el(
    'div',
    { class: `profile story-detail${save.settings.ambientMotion ? ' alive' : ''}` },
    el(
      'div',
      { class: 'scroll', style: { flex: '1' } },
      el(
        'div',
        { class: 'hero' },
        createPortrait(h, { srcs: [story.cover, h.portrait, h.portraitFallback] }),
        el('div', { class: 'shade' }),
        el('div', { class: 'header' }, el('button', { class: 'icon-btn', 'aria-label': '返回', on: { click: back } }, icon('back')), el('div', { class: 'grow' })),
        el('div', { class: 'ai-badge', text: cfg.compliance.aiLabel }),
        el(
          'div',
          { class: 'id' },
          el('div', { class: 'eyebrow', text: `STORY · ${h.pinyin || h.name}` }),
          el('div', { class: 'title-l', style: { marginTop: '6px' }, text: story.title }),
          el('div', { class: 'serif hookline', text: story.hook }),
          el('div', { class: 'tags' }, story.tags.map((t) => el('span', { class: 'chip', text: t }))),
        ),
      ),
      el(
        'div',
        { class: 'body' },
        el('div', { class: 'sec-title', text: '故 事' }),
        el('p', { class: 'desc', text: story.synopsis }),
        story.worldNotes?.length ? el('ul', { class: 'world' }, story.worldNotes.map((w) => el('li', { text: w }))) : null,
        el('div', { class: 'sec-title', text: '登 场 人 物' }),
        el(
          'button',
          { class: 'cast glass', 'aria-label': `查看${h.name}的档案`, on: { click: () => ctx.nav('profile', { id: h.id, from: 'storyDetail', storyId: story.id }) } },
          el('div', { class: 'av' }, createPortrait(h, { small: true })),
          el(
            'div',
            { class: 'info' },
            el('div', { class: 'nm serif', text: h.name }),
            el('div', { class: 'faint', text: `${h.age}岁 · ${h.job}${h.city ? ` · ${h.city}` : ''}` }),
            el('div', { class: 'tl', text: h.tagline }),
            el('div', { class: 'tags' }, (h.personality || []).slice(0, 4).map((p) => el('span', { class: 'tag', text: p }))),
          ),
          icon('next', 'chev'),
        ),
        el('div', { class: 'sec-title', text: '好 感 阶 段' }),
        el('p', { class: 'desc small', text: `你的每一句话、每一个动作都会影响${h.name}对你的好感（0-${cfg.affection.max}）。好感由故事引擎计算：真诚、贴合她喜好的互动会加分，敷衍、重复或踩到她的雷区会减分，每天的增长有上限。跨过每个阶段的门槛，都会触发一段心动事件，并收录进回忆相册。` }),
        stageList,
        who
          ? el(
              'div',
              { class: 'identity-sum glass' },
              el('div', { class: 'k eyebrow', text: 'YOUR ROLE' }),
              el('div', {}, `她叫你「${who.nickname}」 · 你的身份：${who.roleName}`),
              el('button', { class: 'btn btn-ghost', style: { minHeight: '34px', fontSize: '13px', marginTop: '10px' }, text: '修改身份', on: { click: () => ctx.nav('identity', { storyId: story.id, edit: true }) } }),
            )
          : null,
      ),
    ),
    el(
      'div',
      { class: 'cta' },
      el('button', { class: 'btn btn-ghost', 'aria-label': '回忆相册', on: { click: () => ctx.nav('gallery', { id: h.id, from: 'storyDetail', storyId: story.id }) } }, icon('gallery')),
      el('button', { class: 'btn btn-gold', on: { click: start } }, prog.state === 'playing' ? `继续故事 · ${prog.label}` : prog.state === 'setup' ? '进入序章' : '开始故事'),
    ),
  );
  return { el: root };
}
