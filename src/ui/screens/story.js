/**
 * Story screen (ADV layout): stage (scene + portrait), top bar with chapter label and turns,
 * affection meter, dialogue box with typewriter, free-text input (dialogue / action modes).
 */
import { el, icon, wait } from '../dom.js';
import { createStage } from '../components/stage.js';
import { createDialogBox } from '../components/beatPlayer.js';
import { toast, modal, sheet, celebrate, episodeCard } from '../components/overlays.js';
import { stageInfo } from '../../story/affection.js';
import { MAX_INPUT_CHARS } from '../../story/engine.js';
import { EV } from '../../core/eventBus.js';

export function storyScreen(ctx, { id }) {
  const { cfg, save, engine, wallet } = ctx;
  const heroine = ctx.getHeroine(id);
  const hs = engine.ensure(save, id);
  const stages = cfg.affection.stages;
  const s = save.settings;

  const stage = createStage(heroine, { sceneTag: hs.lastSceneTag, particles: s.particles, ambient: s.ambientMotion });
  const dialog = createDialogBox({ aiLabel: cfg.compliance.aiLabel });

  // --- top bar
  const epLabel = el('div', { class: 'ep' });
  const epTitle = el('div', { class: 't' });
  const turnsVal = el('span');
  const turnsBtn = el('button', { class: 'turns', 'aria-label': '剩余次数', on: { click: () => outOfTurns(false) } }, icon('bolt'), turnsVal);
  const topbar = el(
    'div',
    { class: 'topbar' },
    el('button', { class: 'icon-btn', 'aria-label': '返回', on: { click: () => ctx.nav('profile', { id }, { dir: 'back' }) } }, icon('back')),
    el('div', { class: 'chapter' }, epLabel, epTitle),
    el('button', { class: 'icon-btn', 'aria-label': '菜单', on: { click: openMenu } }, icon('menu')),
  );

  // --- affection meter
  const heart = el('span', { class: 'heart', html: '' }, icon('heart'));
  const stageName = el('span', { class: 'stage-name' });
  const mbarFill = el('i');
  const val = el('span', { class: 'val' });
  const meter = el('div', { class: 'meter', 'aria-label': '好感度' }, heart, stageName, el('div', { class: 'mbar' }, mbarFill), val);
  const hud = el('div', { class: 'hud' }, meter, turnsBtn);

  // --- input
  let actionMode = false;
  const modeBtn = el('button', { class: 'mode', text: '对话', 'aria-label': '切换对话或动作' });
  const input = el('input', { type: 'text', maxlength: String(MAX_INPUT_CHARS), placeholder: `对${heroine.name}说点什么…`, enterkeyhint: 'send', 'aria-label': '输入' });
  const sendBtn = el('button', { class: 'send', 'aria-label': '发送' }, icon('send'));
  const inputbar = el('div', { class: 'inputbar locked' }, modeBtn, input, sendBtn);
  modeBtn.addEventListener('click', () => {
    actionMode = !actionMode;
    modeBtn.textContent = actionMode ? '动作' : '对话';
    modeBtn.classList.toggle('action', actionMode);
    input.placeholder = actionMode ? '描述你的动作，如：递给她一杯热茶' : `对${heroine.name}说点什么…`;
  });

  const root = el('div', { class: `story${s.ambientMotion ? ' alive' : ''}` }, stage.root, topbar, hud, el('div', { class: 'ai-badge stage-label', text: cfg.compliance.aiLabel }), el('div', { class: 'spacer' }), dialog.root, inputbar);

  let busy = true;
  const msPerChar = () => cfg.ui.textSpeeds[s.textSpeed] ?? cfg.ui.textSpeeds.normal;

  function refreshHud(animateFrom) {
    const info = stageInfo(hs.affection, stages);
    stageName.textContent = info.stage.name;
    mbarFill.style.width = `${Math.round(info.progress * 100)}%`;
    val.textContent = String(hs.affection);
    turnsVal.textContent = String(wallet.balance(save.wallet));
    epLabel.textContent = `EPISODE ${hs.episode.index}`;
    epTitle.textContent = `第${hs.episode.index}话 · ${hs.episode.title}`;
    if (animateFrom !== undefined && animateFrom !== hs.affection) {
      const d = hs.affection - animateFrom;
      heart.classList.remove('beat');
      void heart.offsetWidth;
      heart.classList.add('beat');
      const f = el('div', { class: `float-gain${d < 0 ? ' neg' : ''}`, text: `${d > 0 ? '+' : ''}${d} ♥` });
      meter.append(f);
      setTimeout(() => f.remove(), 1700);
    }
  }

  function lock(v) {
    busy = v;
    inputbar.classList.toggle('locked', v);
    sendBtn.disabled = v;
  }

  async function play(beats, { sceneTag, moodTag } = {}) {
    if (sceneTag) stage.setScene(sceneTag);
    if (moodTag) stage.setMood(moodTag);
    await dialog.play(beats, heroine, { msPerChar: msPerChar(), holdLast: true });
  }

  async function playHeartEvent(ev) {
    await celebrate({ stageName: ev.stageName, eventTitle: ev.title });
    const prevScene = stage.sceneTag;
    stage.setScene(ev.sceneTag);
    await stage.setFigure([ev.image, heroine.portrait]);
    await dialog.play(ev.beats, heroine, { msPerChar: msPerChar() });
    toast(el('span', {}, '已收录至回忆相册：', el('b', { text: `「${ev.title}」` })));
    await stage.setFigure([heroine.portrait]);
    stage.setScene(prevScene);
  }

  async function outOfTurns(forced = true) {
    const left = wallet.adsLeft(save.wallet);
    const bal = wallet.balance(save.wallet);
    await modal({
      title: forced ? '今日次数已用完' : `剩余次数 ${bal}`,
      body: `每日免费 ${cfg.economy.dailyFreeTurns} 次，零点刷新。\n观看一段短视频可获得 ${cfg.economy.adRewardTurns} 次（今日还可 ${left} 次）。`,
      actions: [
        ...(left > 0
          ? [
              {
                label: `观看视频 +${cfg.economy.adRewardTurns}次`,
                kind: 'gold',
                value: 'ad',
                onClick: async (btn) => {
                  btn.textContent = '视频播放中…';
                  const r = await wallet.grantFromAd(save.wallet, ctx.ads, 'turns');
                  ctx.persist();
                  refreshHud();
                  if (r.ok) toast(el('span', {}, '获得 ', el('b', { text: `${r.granted}` }), ' 次对话机会'));
                  else toast('视频未完整播放，未获得奖励');
                },
              },
            ]
          : []),
        { label: forced ? '明天再来' : '关闭', kind: 'ghost', value: null },
      ],
    });
  }

  async function send() {
    if (busy) return;
    let text = input.value.trim();
    if (!text) return;
    if (actionMode && !/^[（(]/.test(text)) text = `（${text}）`;
    lock(true);
    const before = hs.affection;
    input.value = '';
    dialog.thinking(`${heroine.name}正在想该怎么回应你`);
    const [res] = await Promise.all([engine.sendTurn(save, id, text), wait(350)]);
    if (!res.ok) {
      if (res.error === 'NO_TURNS') {
        input.value = text;
        await play([{ type: 'narration', text: `${heroine.name}安静地等着你。今天的对话次数已经用完了。` }]);
        lock(false);
        return outOfTurns(true);
      }
      input.value = text;
      toast('信号不太好，这次没有扣除次数，请再试一次');
      await play([{ type: 'narration', text: `${heroine.name}似乎没听清，微微侧过头看着你。` }]);
      return lock(false);
    }
    ctx.persist();
    if (res.affection) refreshHud(before);
    else refreshHud();
    await play(res.beats, { sceneTag: res.sceneTag, moodTag: res.moodTag });
    for (const ev of res.heartEvents || []) {
      await waitTapOnDialog();
      await playHeartEvent(ev);
      ctx.bus.emit(EV.HEART_EVENT, { id, event: ev.id });
    }
    if (res.episode) {
      await waitTapOnDialog();
      await episodeCard(res.episode);
      refreshHud();
      await play([{ type: 'narration', text: `第${res.episode.opened.index}话「${res.episode.opened.title}」。${res.episode.opened.hook || ''}` }]);
      ctx.bus.emit(EV.EPISODE_OPENED, { id, episode: res.episode.opened });
    }
    lock(false);
  }

  function waitTapOnDialog() {
    return new Promise((r) => {
      dialog.root.querySelector('.next')?.classList.add('show');
      dialog.root.addEventListener('click', r, { once: true });
    });
  }

  sendBtn.addEventListener('click', send);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) send();
  });

  function openMenu() {
    let sh;
    const item = (label, ico, fn) => el('button', { class: 'btn btn-ghost btn-block', on: { click: () => (sh.close(), fn()) } }, icon(ico), label);
    sh = sheet(
      '菜 单',
      el(
        'div',
        { class: 'menu-list' },
        cfg.features.backlog ? item('对话记录', 'log', openLog) : null,
        item('回忆相册', 'gallery', () => ctx.nav('gallery', { id })),
        item('设置', 'gear', () => ctx.nav('settings', { from: 'story', id })),
        item('返回角色选择', 'back', () => ctx.nav('select', {}, { dir: 'back' })),
        el('div', { class: 'notice', style: { textAlign: 'center' }, text: `${cfg.compliance.aiDisclaimer}${ctx.llm.mode === 'mock' ? '（当前为离线模拟模式）' : ''}` }),
      ),
    );
  }

  function openLog() {
    const items = hs.turns.length
      ? hs.turns.map((t) =>
          t.role === 'player'
            ? el('div', { class: 'log-item player' }, el('div', { class: 'who', text: '你' }), el('div', { text: t.text }))
            : el('div', { class: 'log-item' }, el('div', { class: 'who', text: heroine.name }), t.narration ? el('div', { class: 'nar', text: t.narration }) : null, ...(t.dialogue || []).map((d) => el('div', { text: d.who && d.who !== heroine.name ? `${d.who}：${d.text}` : d.text }))),
        )
      : [el('div', { class: 'faint', style: { textAlign: 'center', padding: '30px 0' }, text: '还没有对话记录' })];
    const list = el('div', { class: 'scroll' }, items);
    sheet('对 话 记 录', list);
    requestAnimationFrame(() => (list.scrollTop = list.scrollHeight));
  }

  return {
    el: root,
    async onEnter() {
      refreshHud();
      const g = wallet.refreshDaily(save.wallet);
      if (g.free) toast(el('span', {}, '今日免费次数 ', el('b', { text: `+${g.free}` })));
      const intro = engine.enter(save, id);
      ctx.persist();
      if (intro.kind === 'opening') {
        await wait(400);
        toast(el('span', {}, '初次相遇 ·', el('b', { text: `「${intro.title}」` })));
      } else if (intro.kind === 'greeting') {
        toast(el('span', {}, el('b', { text: '今日问候' }), ' · 今天第一次聊天额外 +', String(cfg.affection.dailyFirstChatBonus), ' 好感'));
      }
      await play(intro.beats, { sceneTag: intro.sceneTag, moodTag: intro.moodTag });
      lock(false);
    },
    onLeave() {
      stage.destroy();
    },
  };
}
