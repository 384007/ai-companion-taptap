/**
 * Story detail: cover, second-person synopsis, world notes, starting-scenario picker, the FULL
 * prologue as a readable preview (the exact beats that play in-game, from engine.prologueBeats),
 * the cast (heroine profile summary), the affection-stage explainer, endings and the start button.
 * Start -> identity setup (first time) -> story screen (prologue, then free play).
 */
import { el, icon } from '../dom.js';
import { createPortrait } from '../components/portrait.js';
import { storyProgress } from '../../story/progress.js';
import { resolveIdentity } from '../../story/identity.js';
import { introsOf, introOf } from '../../story/intros.js';
import { storyCompletion } from '../../story/completion.js';
import { mainEpisodes } from '../../story/scripted.js';
import { seasonLabel } from '../../story/shelf.js';
import { RARITY_LABEL, endingRequirement, endingReached } from '../../story/endings.js';

/** Placeholder identity for the preview before the player has chosen one. */
const PREVIEW_WHO = { nickname: '〔她对你的称呼〕', roleName: '〔你的身份〕' };

export function storyDetailScreen(ctx, { storyId }) {
  const { cfg, save } = ctx;
  const story = ctx.getStory(storyId);
  const h = ctx.getHeroine(story.heroineId);
  const stages = cfg.affection.stages;
  const prog = storyProgress(save, story, stages);
  const thread = save.stories?.[story.id];
  const who = thread?.identity ? resolveIdentity(story, thread.identity) : null;
  const intros = introsOf(story);
  const started = Boolean(thread?.openingSeen);
  let introId = introOf(story, thread?.introId).id;

  // --- starting scenario picker (locked once the prologue has played)
  const introCards = intros.map((it) =>
    el(
      'button',
      { class: `role-card intro-card${it.id === introId ? ' on' : ''}`, role: 'radio', 'aria-checked': String(it.id === introId), disabled: started && it.id !== introId, dataset: { id: it.id }, on: { click: () => pickIntro(it.id) } },
      el('div', { class: 'nm', text: it.title }),
      it.summary ? el('div', { class: 'ds faint', text: it.summary }) : null,
    ),
  );
  const preview = el('div', { class: 'prologue-preview' });
  function renderPreview() {
    const beats = ctx.engine.prologueBeats(story, h, who || PREVIEW_WHO, introOf(story, introId));
    preview.replaceChildren(
      ...beats
        .filter((b) => b.type !== 'scene')
        .map((b) => (b.type === 'line' ? el('p', { class: 'pv-line' }, el('span', { class: 'pv-who', text: b.who === '@heroine' ? h.name : b.who }), b.text) : el('p', { class: 'pv-nar', text: b.text }))),
    );
  }
  function pickIntro(id) {
    if (started) return;
    introId = id;
    introCards.forEach((c) => {
      const on = c.dataset.id === id;
      c.classList.toggle('on', on);
      c.setAttribute('aria-checked', String(on));
    });
    renderPreview();
  }
  renderPreview();

  const endings = (story.endings || []).map((e) => {
    const got = endingReached(save, story.id, e.id);
    return el(
      'div',
      { class: `ending-row${got ? ' got' : ''}` },
      el('span', { class: `rarity-badge r-${e.rarity.toLowerCase()}`, text: e.rarity }),
      el('div', { class: 'info' }, el('div', { class: 'nm', text: got ? e.title : '？？？' }), el('div', { class: 'ds faint', text: got ? e.summary : `${RARITY_LABEL[e.rarity]} · ${endingRequirement(e, { stages, heroine: h })}` })),
    );
  });

  const start = () => {
    if (!started) ctx.engine.setIntro(save, story.id, introId);
    if (!save.stories?.[story.id]?.identity) return ctx.nav('identity', { storyId: story.id });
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
          el('div', { class: 'title-l', style: { marginTop: '6px' } }, story.title, seasonLabel(story) ? el('span', { class: 'season-tag', text: seasonLabel(story) }) : null),
          el('div', { class: 'serif hookline', text: story.hook }),
          el('div', { class: 'tags' }, story.tags.map((t) => el('span', { class: 'chip', text: t })), (() => {
            const c = storyCompletion(save, story, h);
            return el('span', { class: `chip${c.cleared ? ' gold' : ''}`, text: c.cleared ? `已通关 · ${c.pct}%` : `收集 ${c.pct}%` });
          })()),
        ),
      ),
      el(
        'div',
        { class: 'body' },
        el('div', { class: 'sec-title', text: '故 事' }),
        el('p', { class: 'desc', text: story.synopsis }),
        story.worldNotes?.length ? el('ul', { class: 'world' }, story.worldNotes.map((w) => el('li', { text: w }))) : null,
        el('div', { class: 'sec-title', text: intros.length > 1 ? '选 择 开 场' : '开 场' }),
        el('div', { class: 'roles', role: 'radiogroup', 'aria-label': '开场' }, introCards),
        started ? el('div', { class: 'faint hint-s', text: '故事已开始，开场不可更换（可在设置中重置这个故事）。' }) : null,
        el('div', { class: 'sec-title', text: '序 章 预 览' }),
        el('div', { class: 'faint hint-s', text: who ? '进入故事后，这些段落会原样播放。' : '进入故事后，这些段落会原样播放；〔〕中的内容会替换为你设定的身份。' }),
        preview,
        mainEpisodes(story).length ? el('div', { class: 'sec-title', text: '剧 集' }) : null,
        mainEpisodes(story).length
          ? el(
              'ol',
              { class: 'ep-list' },
              mainEpisodes(story).map((e, i) => {
                const log = thread?.scriptLog?.[e.id];
                return el('li', { class: log ? `done ${log.outcome}` : '' }, el('div', { class: 'nm', text: `第${i + 1}话「${e.title}」` }), el('div', { class: 'ds faint', text: `目标：${e.goal}` }), log ? el('span', { class: 'grade', text: log.outcome === 'complete' ? log.rating : '冷' }) : null);
              }),
            )
          : null,
        el('div', { class: 'sec-title', text: '登 场 人 物' }),
        el(
          'button',
          { class: 'cast glass', 'aria-label': `查看${h.name}的档案`, on: { click: () => ctx.nav('profile', { id: h.id, from: 'storyDetail', storyId: story.id }) } },
          el('div', { class: 'av' }, createPortrait(h, { small: true, srcs: [h.avatar, h.portrait, h.portraitFallback] })),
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
        endings.length ? el('div', { class: 'sec-title', text: '结 局' }) : null,
        endings.length ? el('div', { class: 'endings' }, endings) : null,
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
