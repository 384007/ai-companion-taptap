import { el, icon } from '../dom.js';
import { modal, toast } from '../components/overlays.js';
import { createDefaultSave } from '../../core/schema.js';
import { voiceAutoplayOn } from '../../voice/service.js';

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
  const playedStories = ctx.stories.filter((st) => save.stories?.[st.id]);
  const resetOne = async (h) => {
    const ok = await modal({ title: `重置与${h.name}的自由聊天？`, body: '角色模式下的好感度、剧情记忆都会清空，且无法恢复。故事模式的进度不受影响。', actions: [{ label: '确认重置', kind: 'gold', value: true }, { label: '再想想', kind: 'ghost', value: false }] });
    if (!ok) return;
    delete save.heroines[h.id];
    ctx.persist();
    toast(`已重置与${h.name}的自由聊天`);
    ctx.nav('settings', params, { dir: 'fade' });
  };
  const resetStory = async (st) => {
    const ok = await modal({ title: `重置《${st.title}》？`, body: '该故事的身份设定、好感度和剧情记忆都会清空，下次进入会重新播放序章。', actions: [{ label: '确认重置', kind: 'gold', value: true }, { label: '再想想', kind: 'ghost', value: false }] });
    if (!ok) return;
    delete save.stories[st.id];
    if (save.lastStoryId === st.id) save.lastStoryId = '';
    ctx.persist();
    toast(`已重置《${st.title}》`);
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
    ctx.nav('home', {}, { dir: 'fade' });
  };

  const back = () => (params.from === 'story' ? ctx.nav('story', { id: params.id, storyId: params.storyId }, { dir: 'back' }) : ctx.nav(params.from === 'select' ? 'select' : 'home', {}, { dir: 'back' }));
  const minutes = ctx.timer.activeMinutes;
  const bal = ctx.turns.balance(save);
  const SYNC_LABEL = { idle: '未同步', syncing: '同步中…', synced: '已同步', pending: '等待上传', offline: '离线（仅本地，下次启动时同步）', error: '上传失败，稍后重试', blocked: '云端存档来自更新版本，已暂停同步' };
  const sync = ctx.sync?.status || 'idle';
  const online = ctx.backend.mode === 'live';
  const bindTap = async () => {
    try {
      await ctx.auth.bindTapTap();
    } catch {
      toast('TapTap 账号绑定即将开放');
    }
  };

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
        el('div', { class: 'g-title', text: '语 音' }),
        row('语音自动播放', ctx.voice?.service.available ? '每日问候、心动事件等重要台词出现时自动播放她的语音' : '当前设备不支持语音播放', sw(voiceAutoplayOn(s), (v) => set('voiceAutoplay', v))),
      ),
      el(
        'div',
        { class: 'set-group glass' },
        el('div', { class: 'g-title', text: '状 态' }),
        row('故事引擎', ctx.llm.mode === 'live' ? `在线 · ${ctx.llm.router.lastModel || cfg.llm.models[0]?.id || ''}` : '离线模拟模式（未配置后端）', el('span', { class: 'chip', text: ctx.llm.mode === 'live' ? 'LIVE' : 'MOCK' })),
        row('剩余对话次数', `${ctx.turns.authority === 'server' ? '由服务器结算 · ' : ''}每日免费 ${cfg.economy.dailyFreeTurns} 次 · 今日还可看视频 ${ctx.turns.adsLeft(save)} 次`, el('span', { class: 'chip gold', text: bal === null ? '—' : String(bal) })),
        row('本次游玩时长', `连续游玩 ${cfg.compliance.restReminderMinutes.join(' / ')} 分钟时会提醒休息`, el('span', { class: 'muted', text: `${minutes} 分钟` })),
      ),
      el(
        'div',
        { class: 'set-group glass' },
        el('div', { class: 'g-title', text: '账 号 与 同 步' }),
        row('玩家 ID', ctx.auth.isBound() ? '已绑定账号' : '匿名账号 · 存档按此 ID 保存在云端', el('span', { class: 'muted mono', text: String(ctx.playerId).slice(0, 8) })),
        row('云存档', online ? SYNC_LABEL[sync] || sync : '离线模拟后端（未配置服务器）', el('span', { class: 'chip', text: online ? 'LIVE' : 'MOCK' })),
        row('角色与故事库', `版本 ${ctx.registry.version} · ${ctx.heroines.length} 位角色 · ${ctx.stories.length} 个故事`, el('span')),
        row('TapTap 登录', '绑定后可在多台设备间同步（即将开放）', el('button', { class: 'btn btn-ghost', style: { minHeight: '36px', padding: '0 14px', fontSize: '13px' }, text: '绑定', on: { click: bindTap } })),
      ),
      el(
        'div',
        { class: 'set-group glass' },
        el('div', { class: 'g-title', text: '存 档' }),
        ...playedStories.map((st) => row(`重置《${st.title}》`, `好感 ${save.stories[st.id].affection} · 第${save.stories[st.id].episode.index}话`, el('button', { class: 'btn btn-ghost danger', style: { minHeight: '36px', padding: '0 14px', fontSize: '13px' }, text: '重置', on: { click: () => resetStory(st) } }))),
        ...met.map((h) => row(`重置 ${h.name}（自由聊天）`, `好感 ${save.heroines[h.id].affection} · 第${save.heroines[h.id].episode.index}话`, el('button', { class: 'btn btn-ghost danger', style: { minHeight: '36px', padding: '0 14px', fontSize: '13px' }, text: '重置', on: { click: () => resetOne(h) } }))),
        ...(met.length || playedStories.length ? [] : [row('暂无存档', '开始任意故事后会自动存档', el('span'))]),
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
