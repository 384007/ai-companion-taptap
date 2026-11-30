/**
 * Player identity setup (per story, skippable with defaults):
 *   - what she calls you (nickname)
 *   - your role in her world: the story's 2-3 preset roles, or a free-text custom role
 *   - 设定卡 (player note): free-text facts about you, encouraged before turn 1
 * Saved through engine.setIdentity / engine.setPlayerNote; injected into every turn's prompt.
 */
import { el, icon } from '../dom.js';
import { toast } from '../components/overlays.js';
import { createPortrait } from '../components/portrait.js';
import { NICKNAME_MAX, CUSTOM_ROLE_MAX, CUSTOM_ROLE_ID, PLAYER_NOTE_MAX, defaultIdentity } from '../../story/identity.js';

export function identityScreen(ctx, { storyId, edit = false }) {
  const { save, engine } = ctx;
  const story = ctx.getStory(storyId);
  const h = ctx.getHeroine(story.heroineId);
  const current = save.stories?.[story.id]?.identity || defaultIdentity(story);
  let roleId = current.roleId;

  const nick = el('input', { type: 'text', maxlength: String(NICKNAME_MAX), placeholder: `默认：${defaultIdentity(story).nickname}`, value: current.skipped ? '' : current.nickname, 'aria-label': '她对你的称呼', enterkeyhint: 'done' });
  const custom = el('input', { type: 'text', maxlength: String(CUSTOM_ROLE_MAX), placeholder: '例如：她大学时代的学弟／学妹', value: current.customRole || '', 'aria-label': '自定义身份' });
  const note = el('textarea', { class: 'note-input', maxlength: String(PLAYER_NOTE_MAX), rows: '5', placeholder: '例如：我是自由插画师，刚搬来这座城市；怕冷，喜欢深夜的便利店；说话有点慢热。', 'aria-label': '设定卡' });
  note.value = save.stories?.[story.id]?.playerNote || '';
  const noteCount = el('span', { class: 'faint', text: `${note.value.length}/${PLAYER_NOTE_MAX}` });
  note.addEventListener('input', () => (noteCount.textContent = `${note.value.length}/${PLAYER_NOTE_MAX}`));
  const err = el('div', { class: 'id-err', role: 'alert' });

  const options = [...story.roles.map((r) => ({ id: r.id, name: r.name, desc: r.desc })), { id: CUSTOM_ROLE_ID, name: '自定义身份', desc: '用一句话写下你在她世界里的身份。' }];
  const cards = options.map((o) =>
    el(
      'button',
      { class: `role-card${o.id === roleId ? ' on' : ''}`, role: 'radio', 'aria-checked': String(o.id === roleId), dataset: { id: o.id }, on: { click: () => pickRole(o.id) } },
      el('div', { class: 'nm', text: o.name }),
      el('div', { class: 'ds faint', text: o.desc }),
    ),
  );
  const customWrap = el('div', { class: `custom-role${roleId === CUSTOM_ROLE_ID ? '' : ' hide'}` }, custom);

  function pickRole(id) {
    roleId = id;
    cards.forEach((c) => {
      const on = c.dataset.id === id;
      c.classList.toggle('on', on);
      c.setAttribute('aria-checked', String(on));
    });
    customWrap.classList.toggle('hide', id !== CUSTOM_ROLE_ID);
    if (id === CUSTOM_ROLE_ID) custom.focus?.();
  }

  const go = () => ctx.nav('story', { id: h.id, storyId: story.id }, { dir: 'fade' });
  const finish = (skipped) => {
    const input = skipped ? { ...defaultIdentity(story), skipped: true } : { nickname: nick.value, roleId, customRole: custom.value, skipped: false };
    const res = engine.setIdentity(save, story.id, input);
    if (!res.ok) {
      err.textContent = res.errors.join('；');
      return;
    }
    if (!skipped) {
      const nr = engine.setPlayerNote(save, story.id, note.value);
      if (!nr.ok) {
        err.textContent = nr.errors.join('；');
        return;
      }
    }
    ctx.persist();
    if (edit) {
      toast('身份已更新，下一句对话起生效');
      return ctx.nav('storyDetail', { storyId: story.id }, { dir: 'back' });
    }
    go();
  };

  const root = el(
    'div',
    { class: 'identity' },
    el('div', { class: 'header' }, el('button', { class: 'icon-btn', 'aria-label': '返回', on: { click: () => ctx.nav('storyDetail', { storyId: story.id }, { dir: 'back' }) } }, icon('back')), el('div', { class: 'grow' }, el('div', { class: 'h-title', text: '你是谁' }), el('div', { class: 'h-sub', text: `《${story.title}》 · 身份设定` })), edit ? null : el('button', { class: 'btn btn-ghost skip', text: '跳过', on: { click: () => finish(true) } })),
    el(
      'div',
      { class: 'scroll body', style: { flex: '1' } },
      el('div', { class: 'id-hero' }, el('div', { class: 'av' }, createPortrait(h, { small: true })), el('div', { class: 'faint', text: `在${h.name}的世界里，你会以怎样的身份出现？可以随时在故事页修改。` })),
      el('div', { class: 'sec-title', text: '她 怎 么 称 呼 你' }),
      el('div', { class: 'field' }, nick, el('div', { class: 'hint faint', text: `最多 ${NICKNAME_MAX} 个字。留空则使用「${defaultIdentity(story).nickname}」。` })),
      el('div', { class: 'sec-title', text: '你 的 身 份' }),
      el('div', { class: 'roles', role: 'radiogroup' }, cards),
      customWrap,
      el('div', { class: 'sec-title', text: '设 定 卡' }),
      el('div', { class: 'note-tip' }, el('b', { text: '推荐在第一句对话前填写。' }), `写下${h.name}可以知道的关于你的事，她会在每一轮对话里记得。之后也可以在故事菜单里随时修改。`),
      el('div', { class: 'field' }, note, el('div', { class: 'note-meta' }, noteCount)),
      err,
    ),
    el('div', { class: 'cta' }, el('button', { class: 'btn btn-gold btn-block', text: edit ? '保存身份' : '以这个身份开始', on: { click: () => finish(false) } })),
  );
  return { el: root };
}
