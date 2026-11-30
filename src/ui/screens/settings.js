import { el, icon } from '../dom.js';
import { modal, toast } from '../components/overlays.js';
import { createDefaultSave } from '../../core/schema.js';

export function settingsScreen(ctx, params = {}) {
  const { cfg, save } = ctx;
  const s = save.settings;

  const seg = (options, value, onChange) => {
    const wrap = el('div', { class: 'seg', role: 'radiogroup' });
    for (const [v, label] of options) {
      const b = el('button', { class: v === value ? 'on' : '', text: label, role: 'radio', 'aria-checked': String(v === value) });
      b.addEventListener('click', () => {
        [...wrap.children].forEach((c) => c.classList.remove('on'));
        b.classList.add('on');
        onChange(v);
      });
      wrap.append(b);
    }
    return wrap;
  };
  const sw = (on, onChange) => {
    const b = el('button', { class: `switch${on ? ' on' : ''}`, role: 'switch', 'aria-checked': String(on) });
    b.addEventListener('click', () => {
      const v = !b.classList.contains('on');
      b.classList.toggle('on', v);
      b.setAttribute('aria-checked', String(v));
      onChange(v);
    });
    return b;
  };
  const row = (label, sub, control) => el('div', { class: 'set-row' }, el('div', {}, el('div', { text: label }), sub ? el('div', { class: 'sub', text: sub }) : null), control);
  const set = (k, v) => {
    s[k] = v;
    ctx.persist();
  };

  const met = ctx.heroines.filter((h) => save.heroines[h.id]);
  const resetOne = async (h) => {
    const ok = await modal({ title: `重置与${h.name}的故事？`, body: '好感度、剧情记忆和该角色的回忆收集都会清空，且无法恢复。', actions: [{ label: '确认重置', kind: 'gold', value: true }, { label: '再想想', kind: 'ghost', value: false }] });
    if (!ok) return;
    delete save.heroines[h.id];
    ctx.persist();
    toast(`已重置与${h.name}的故事`);
    ctx.nav('settings', params, { dir: 'fade' });
  };
  const resetAll = async () => {
    const ok = await modal({ title: '清除全部存档？', body: '所有角色的进度、回忆与设置都将被清除，且无法恢复。今日次数不会因此重置。', actions: [{ label: '全部清除', kind: 'gold', value: true }, { label: '取消', kind: 'ghost', value: false }] });
    if (!ok) return;
    const wallet = save.wallet;
    const fresh = createDefaultSave(Date.now());
    for (const k of Object.keys(save)) delete save[k];
    Object.assign(save, fresh, { wallet });
    ctx.persist();
    toast('存档已清除');
    ctx.nav('select', {}, { dir: 'fade' });
  };

  const back = () => (params.from === 'story' ? ctx.nav('story', { id: params.id }, { dir: 'back' }) : ctx.nav('select', {}, { dir: 'back' }));
  const minutes = ctx.timer.activeMinutes;

  const root = el(
    'div',
    { class: 'settings' },
    el('div', { class: 'header' }, el('button', { class: 'icon-btn', 'aria-label': '返回', on: { click: back } }, icon('back')), el('div', { class: 'grow' }, el('div', { class: 'h-title', text: '设置' }), el('div', { class: 'h-sub', text: 'SETTINGS' }))),
    el(
      'div',
      { class: 'scroll body', style: { flex: '1' } },
      el(
        'div',
        { class: 'set-group glass' },
        el('div', { class: 'g-title', text: '阅 读' }),
        row('文字速度', '打字机效果的播放速度', seg([['slow', '慢'], ['normal', '标准'], ['fast', '快'], ['instant', '瞬间']], s.textSpeed, (v) => set('textSpeed', v))),
        row('光点粒子', '场景中的漂浮光点与庆祝特效', sw(s.particles, (v) => set('particles', v))),
        row('立绘动态', '呼吸感与视差', sw(s.ambientMotion, (v) => set('ambientMotion', v))),
      ),
      el(
        'div',
        { class: 'set-group glass' },
        el('div', { class: 'g-title', text: '状 态' }),
        row('故事引擎', ctx.llm.mode === 'live' ? `在线 · ${ctx.llm.router.lastModel || cfg.llm.models[0]?.id || ''}` : '离线模拟模式（未配置后端）', el('span', { class: 'chip', text: ctx.llm.mode === 'live' ? 'LIVE' : 'MOCK' })),
        row('剩余对话次数', `每日免费 ${cfg.economy.dailyFreeTurns} 次 · 今日还可看视频 ${ctx.wallet.adsLeft(save.wallet)} 次`, el('span', { class: 'chip gold', text: String(ctx.wallet.balance(save.wallet)) })),
        row('本次游玩时长', `连续游玩 ${cfg.compliance.restReminderMinutes.join(' / ')} 分钟时会提醒休息`, el('span', { class: 'muted', text: `${minutes} 分钟` })),
      ),
      el(
        'div',
        { class: 'set-group glass' },
        el('div', { class: 'g-title', text: '存 档' }),
        ...(met.length ? met.map((h) => row(`重置 ${h.name}`, `好感 ${save.heroines[h.id].affection} · 第${save.heroines[h.id].episode.index}话`, el('button', { class: 'btn btn-ghost danger', style: { minHeight: '36px', padding: '0 14px', fontSize: '13px' }, text: '重置', on: { click: () => resetOne(h) } }))) : [row('暂无角色存档', '与任意角色相遇后会自动存档', el('span'))]),
        row('清除全部存档', '不可恢复', el('button', { class: 'btn btn-ghost danger', style: { minHeight: '36px', padding: '0 14px', fontSize: '13px' }, text: '清除', on: { click: resetAll } })),
      ),
      el(
        'div',
        { class: 'set-group glass' },
        el('div', { class: 'g-title', text: '关 于' }),
        el('div', { class: 'notice' }, el('div', { text: cfg.compliance.aiDisclaimer }), el('div', { style: { marginTop: '8px' }, text: '健康游戏忠告：' + cfg.compliance.healthNotice.join(' ') }), el('div', { style: { marginTop: '8px' }, text: `${cfg.app.title} v${cfg.app.version}` })),
      ),
    ),
  );
  return { el: root };
}
