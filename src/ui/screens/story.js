/**
 * Story screen (ADV layout): stage (scene + portrait), top bar with chapter label and turns,
 * affection meter, dialogue box with typewriter, suggested-reply chips, free-text input
 * (dialogue / action modes).
 *
 * Params: { id: heroineId, storyId? }. With storyId the screen runs story mode (prologue on first
 * entry, identity + player note injected every turn, in-world status header on each reply, endings,
 * 设定卡 editor and the read-only memory panel); without it, character-mode free chat (V1).
 */
import { el, icon, wait } from '../dom.js';
import { createStage } from '../components/stage.js';
import { createDialogBox } from '../components/beatPlayer.js';
import { createDialogVoice } from '../components/voiceBar.js';
import { voiceAutoplayOn } from '../../voice/service.js';
import { createSuggestionChips } from '../components/suggestions.js';
import { createChoicePanel } from '../components/choicePanel.js';
import { toast, modal, sheet, celebrate, episodeCard, endingCard } from '../components/overlays.js';
import { memorySections } from '../../story/memory.js';
import { PLAYER_NOTE_MAX } from '../../story/identity.js';
import { RARITY_LABEL } from '../../story/endings.js';
import { stageInfo } from '../../story/affection.js';
import { MAX_INPUT_CHARS } from '../../story/engine.js';
import { EV } from '../../core/eventBus.js';
import { openMediaViewer } from '../components/mediaViewer.js';
import { createMediaBubble } from '../components/mediaMessage.js';
import { awaitPromisedPhoto } from '../../story/chatMedia.js';

export function storyScreen(ctx, { id, storyId }) {
  const { cfg, save, engine, turns } = ctx;
  const heroine = ctx.getHeroine(id);
  const story = storyId ? ctx.getStory(storyId) : null;
  const opts = story ? { storyId: story.id } : {};
  const hs = engine.ensure(save, id, opts);
  const stages = cfg.affection.stages;
  const s = save.settings;

  const stage = createStage(heroine, { sceneTag: hs.lastSceneTag, particles: s.particles, ambient: s.ambientMotion });
  // voice messages（语音条）on heroine lines; hidden entirely when there is no playback path
  const voice = ctx.voice?.service.available ? createDialogVoice({ player: ctx.voice.player, service: ctx.voice.service, heroineId: id, autoplay: () => voiceAutoplayOn(s), cps: cfg.voice?.charsPerSecond }) : null;
  // in-chat photo / video messages open in the shared media viewer (no badge, no download)
  const openChatMedia = (entry) => openMediaViewer(entry, { caption: heroine.name, title: entry.kind === 'video' ? '视 频' : '照 片' });
  const dialog = createDialogBox({ aiLabel: cfg.compliance.aiLabel, voice, onOpenMedia: openChatMedia });
  const goBack = () => (story ? ctx.nav('storyDetail', { storyId: story.id }, { dir: 'back' }) : ctx.nav('profile', { id }, { dir: 'back' }));

  // --- top bar
  const epLabel = el('div', { class: 'ep' });
  const epTitle = el('div', { class: 't' });
  const turnsVal = el('span');
  const turnsBtn = el('button', { class: 'turns', 'aria-label': '剩余次数', on: { click: () => outOfTurns(false) } }, icon('bolt'), turnsVal);
  const topbar = el(
    'div',
    { class: 'topbar' },
    el('button', { class: 'icon-btn', 'aria-label': '返回', on: { click: goBack } }, icon('back')),
    el('div', { class: 'chapter' }, epLabel, epTitle),
    el('button', { class: 'icon-btn', 'aria-label': '菜单', on: { click: openMenu } }, icon('menu')),
  );

  // --- affection meter
  const heart = el('span', { class: 'heart', html: '' }, icon('heart'));
  const stageName = el('span', { class: 'stage-name' });
  const mbarFill = el('i');
  const val = el('span', { class: 'val' });
  const meter = el('div', { class: 'meter', 'aria-label': '好感度' }, heart, stageName, el('div', { class: 'mbar' }, mbarFill), val);
  const coldBadge = el('div', { class: 'cold-badge hide', 'aria-label': '冷淡期' });
  const moodBadge = el('div', { class: 'mood-badge hide' });
  const hud = el('div', { class: 'hud' }, el('div', { class: 'hud-left' }, meter, el('div', { class: 'hud-tags' }, moodBadge, coldBadge)), turnsBtn);

  // --- suggested replies + input
  const chips = createSuggestionChips({ onSend: (text) => send(text) });
  const choicePanel = createChoicePanel();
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

  const root = el('div', { class: `story${s.ambientMotion ? ' alive' : ''}` }, stage.root, topbar, hud, el('div', { class: 'spacer' }), dialog.root, choicePanel.root, chips.root, inputbar);

  let busy = true;
  let left = false;
  // live photos: requested as soon as the reply arrives. The photo she promised is shown in the
  // same turn, right after her reply and before anything else the turn causes (episode card,
  // scenes), when it is ready within chatMedia.inlineWaitMs; a slower one arrives later, like a
  // chat message, as soon as the screen is idle.
  const mediaQueue = [];
  function requestLivePhoto(req) {
    return req ? engine.deliverPhoto(save, id, req).catch(() => null) : null;
  }
  async function showPromisedPhoto(pending) {
    const beat = await awaitPromisedPhoto(pending, {
      waitMs: cfg.chatMedia?.inlineWaitMs ?? 8000,
      wait,
      onSlow: () => toast(`${heroine.name}正在拍照…`, 1800),
      onLate: (late) => {
        if (left) return;
        ctx.persist();
        mediaQueue.push(late);
        drainMedia();
      },
    });
    if (!beat || left) return;
    ctx.persist();
    await play([beat]);
  }
  async function drainMedia() {
    if (busy || left || choicePanel.open || !mediaQueue.length) return;
    lock(true);
    await play(mediaQueue.splice(0));
    lock(false);
  }
  const msPerChar = () => cfg.ui.textSpeeds[s.textSpeed] ?? cfg.ui.textSpeeds.normal;
  const balanceText = () => {
    const b = turns.balance(save);
    return b === null || b === undefined ? '—' : String(b);
  };

  function refreshHud(animateFrom) {
    const info = stageInfo(hs.affection, stages);
    stageName.textContent = info.stage.name;
    mbarFill.style.width = `${Math.round(info.progress * 100)}%`;
    val.textContent = String(hs.affection);
    turnsVal.textContent = balanceText();
    epLabel.textContent = story ? `${story.title} · EP ${hs.episode.index}` : `EPISODE ${hs.episode.index}`;
    epTitle.textContent = `第${hs.episode.index}话 · ${hs.episode.title}`;
    const cold = story && hs.cold?.turnsLeft > 0;
    coldBadge.classList.toggle('hide', !cold);
    if (cold) coldBadge.textContent = `冷淡中 · ${hs.cold.turnsLeft}`;
    const mood = story && heroine.moods?.find((m) => m.id === hs.session?.moodId);
    moodBadge.classList.toggle('hide', !mood);
    if (mood) moodBadge.textContent = `今日 · ${mood.name}`;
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
    chips.setEnabled(!v);
  }

  /** Scene beats switch the background and pick a library photo; `media` ids show that entry. */
  function onBeat(b) {
    if (b.type === 'scene') {
      stage.setScene(b.sceneTag);
      stage.showMedia(b.media ? engine.mediaById(save, id, b.media) : engine.mediaFor(save, id, { sceneTag: b.sceneTag, mood: b.mood, seed: `beat|${b.sceneTag}` }));
    } else if (b.media) stage.showMedia(engine.mediaById(save, id, b.media));
  }

  async function play(beats, { sceneTag, moodTag, status, media } = {}) {
    if (media !== undefined) stage.showMedia(media);
    if (story && status !== undefined) dialog.setStatus(status?.text || '');
    if (sceneTag) stage.setScene(sceneTag);
    if (moodTag) stage.setMood(moodTag);
    await dialog.play(beats, heroine, { msPerChar: msPerChar(), holdLast: true, onBeat });
  }

  async function playHeartEvent(ev) {
    await celebrate({ stageName: ev.stageName, eventTitle: ev.title });
    const prevScene = stage.sceneTag;
    stage.setScene(ev.sceneTag);
    if (ev.mediaEntry?.kind === 'video') stage.showMedia(ev.mediaEntry);
    else await stage.setFigure([ev.mediaEntry?.url || ev.image, heroine.portrait, heroine.portraitFallback]);
    await dialog.play(ev.beats, heroine, { msPerChar: msPerChar() });
    toast(el('span', {}, '已收录至回忆相册：', el('b', { text: `「${ev.title}」` })));
    await stage.showMedia(null);
    stage.setScene(prevScene);
  }

  /** Refill flow: shown when turns run out (locally, or when the server says they are exhausted). */
  async function outOfTurns(forced = true, info = null) {
    const left = Number.isFinite(info?.adsLeft) ? Math.min(info.adsLeft, turns.adsLeft(save)) : turns.adsLeft(save);
    const bal = balanceText();
    const server = turns.authority === 'server';
    await modal({
      title: forced ? '今日次数已用完' : `剩余次数 ${bal}`,
      body: `${server ? '对话次数由服务器统一结算。' : ''}每日免费 ${cfg.economy.dailyFreeTurns} 次，零点刷新。\n观看一段短视频可获得 ${cfg.economy.adRewardTurns} 次（今日还可 ${left} 次）。`,
      actions: [
        ...(left > 0
          ? [
              {
                label: `观看视频 +${cfg.economy.adRewardTurns}次`,
                kind: 'gold',
                value: 'ad',
                onClick: async (btn) => {
                  btn.textContent = '视频播放中…';
                  const r = await turns.grantFromAd(save, ctx.ads, 'turns', { backend: ctx.backend, playerId: ctx.playerId });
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

  /** Send typed input, or a tapped suggestion chip (`preset`). */
  async function send(preset) {
    if (busy) return;
    const fromChip = typeof preset === 'string';
    let text = fromChip ? preset.trim() : input.value.trim();
    if (!text) return;
    if (!fromChip && actionMode && !/^[（(]/.test(text)) text = `（${text}）`;
    if (choicePanel.open) choicePanel.hide();
    lock(true);
    chips.clear();
    const before = hs.affection;
    const typed = input.value;
    input.value = '';
    dialog.thinking(`${heroine.name}正在想该怎么回应你`);
    const [res] = await Promise.all([engine.sendTurn(save, id, text, opts), wait(350)]);
    if (!res.ok && res.error === 'CHOICE_PENDING') {
      input.value = fromChip ? typed : text;
      dialog.setStatus(null);
      await play([{ type: 'narration', text: `${heroine.name}在等你的回答。` }]);
      lock(false);
      return offerChoice(res.choice);
    }
    if (!res.ok) {
      input.value = fromChip ? typed : text;
      if (!fromChip) chips.set(hs.lastSuggestions);
      else chips.set([text, ...(hs.lastSuggestions || []).filter((x) => x !== text)]);
      if (res.error === 'NO_TURNS') {
        refreshHud();
        await play([{ type: 'narration', text: `${heroine.name}安静地等着你。今天的对话次数已经用完了。` }]);
        lock(false);
        return outOfTurns(true, res.info);
      }
      toast('信号不太好，这次没有扣除次数，请再试一次');
      await play([{ type: 'narration', text: `${heroine.name}似乎没听清，微微侧过头看着你。` }]);
      return lock(false);
    }
    ctx.persist();
    const photo = requestLivePhoto(res.photoRequest);
    if (res.affection) refreshHud(before);
    else refreshHud();
    await play(res.beats, { sceneTag: res.sceneTag, moodTag: res.moodTag, status: res.status, media: res.media });
    await showPromisedPhoto(photo);
    await handleOutcome(res);
    chips.set(res.suggestions);
    lock(false);
    const pendingLeft = engine.pendingChoice(save, id, opts); // fresh: handleOutcome may already have answered it
    if (pendingLeft) offerChoice(pendingLeft);
    else drainMedia();
  }

  /**
   * Everything a turn or a choice can cause, in a fixed order: stage change, heart events (with
   * their blocking choice), cold period, tension scene, episode results, surprise, endings.
   */
  async function handleOutcome(res) {
    const st = res.stage;
    if (st?.first && !(res.heartEvents || []).length) {
      await waitTapOnDialog();
      await celebrate({ stageName: st.name, eventTitle: `关系进入「${st.name}」` });
    } else if (st?.regained) toast(el('span', {}, '关系回暖：', el('b', { text: `「${st.from}」→「${st.name}」` })));
    if (st?.down) {
      toast(el('span', {}, '关系降温：', el('b', { text: `「${st.from}」→「${st.name}」` })), 3200);
      await play([{ type: 'narration', text: `${heroine.name}和你之间，好像隔开了一点距离。` }]);
    }
    for (const ev of res.heartEvents || []) {
      await waitTapOnDialog();
      await playHeartEvent(ev);
      ctx.bus.emit(EV.HEART_EVENT, { id, event: ev.id });
      if (ev.choice) await offerChoice({ ...ev.choice, blocking: true, source: 'heart', id: ev.id });
    }
    if (res.cold?.state === 'started' || res.cold?.state === 'ended') {
      if (res.cold.beats?.length) {
        await waitTapOnDialog();
        await play(res.cold.beats);
      }
      toast(res.cold.state === 'started' ? `${heroine.name}有点不高兴了……接下来几轮她会冷淡一些` : `${heroine.name}的态度缓和了`);
      refreshHud();
    }
    if (res.tension) {
      await waitTapOnDialog();
      await play(res.tension.beats);
      if (res.tension.choice) await offerChoice(res.tension.choice);
    }
    if (res.episode) {
      await waitTapOnDialog();
      if (res.episode.result?.beats?.length) {
        await play(res.episode.result.beats);
        await waitTapOnDialog();
      }
      await episodeCard(res.episode);
      refreshHud();
      const opening = res.episode.openingBeats?.length ? res.episode.openingBeats : [{ type: 'narration', text: `第${res.episode.opened.index}话「${res.episode.opened.title}」。${res.episode.opened.hook || ''}` }];
      await play(opening);
      if (res.episode.opened.goal) toast(el('span', {}, '本集目标：', el('b', { text: res.episode.opened.goal })), 3600);
      ctx.bus.emit(EV.EPISODE_OPENED, { id, episode: res.episode.opened });
    }
    if (res.surprise) {
      await waitTapOnDialog();
      toast(el('span', {}, '意外事件 ·', el('b', { text: `「${res.surprise.title}」` })));
      await play(res.surprise.beats);
    }
    if (res.social) await playSocial(res.social);
    for (const end of res.endings || []) {
      await waitTapOnDialog();
      await endingCard({ rarity: end.rarity, rarityLabel: RARITY_LABEL[end.rarity], title: end.title, summary: end.summary });
      const prevScene = stage.sceneTag;
      if (end.sceneTag) stage.setScene(end.sceneTag);
      await dialog.play(end.beats, heroine, { msPerChar: msPerChar() });
      stage.setScene(prevScene);
      toast(el('span', {}, `${end.rarity} 结局已收录至回忆相册：`, el('b', { text: `「${end.title}」` })));
      await play([{ type: 'narration', text: '—— 结局达成。你们的故事仍会继续。——' }]);
    }
  }

  /**
   * Social circle (supplement 6): probing, a jealousy scene, a confrontation or an encounter. The
   * blocking choice (story mode) is offered here; nothing in it can lock or end the story.
   */
  async function playSocial(ev, { tap = true } = {}) {
    if (!ev?.beats?.length) return;
    if (tap) await waitTapOnDialog();
    const label = { scene: '小插曲', confront: '摊牌', encounter: '偶遇' }[ev.kind];
    if (label) toast(el('span', {}, `${label} ·`, el('b', { text: ev.kind === 'encounter' && ev.withName ? `「${ev.withName}」` : `「${ev.title}」` })));
    await play(ev.beats);
    if (ev.choice) await offerChoice(ev.choice);
  }

  /**
   * Show a written choice. Blocking: the input bar is hidden until the player picks.
   * Non-blocking: shown above the input; typing instead dismisses it (the engine drops it).
   */
  async function offerChoice(choice) {
    if (!choice || !story || choicePanel.open) return;
    inputbar.classList.toggle('hidden', Boolean(choice.blocking));
    chips.root.classList.toggle('hidden', Boolean(choice.blocking));
    const optionId = await choicePanel.show(choice);
    inputbar.classList.remove('hidden');
    chips.root.classList.remove('hidden');
    if (!optionId) return;
    lock(true);
    const before = hs.affection;
    const r = await engine.choose(save, id, optionId, opts);
    if (!r.ok) return lock(false);
    ctx.persist();
    refreshHud(before);
    await play(r.beats);
    await handleOutcome(r); // may offer nested choices (e.g. a choice that crosses another stage)
    lock(false);
    const pendingLeft = engine.pendingChoice(save, id, opts);
    if (pendingLeft) await offerChoice(pendingLeft);
    else drainMedia();
  }

  function waitTapOnDialog() {
    return new Promise((r) => {
      dialog.root.querySelector('.next')?.classList.add('show');
      dialog.root.addEventListener('click', r, { once: true });
    });
  }

  sendBtn.addEventListener('click', () => send());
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
        story ? item('设定卡', 'menu', openNote) : null,
        story ? item('她的记忆', 'heart', openMemory) : null,
        story ? item('故事详情与身份', 'spark', () => ctx.nav('storyDetail', { storyId: story.id }, { dir: 'back' })) : null,
        item(`${heroine.name}的档案`, 'heartLine', () => ctx.nav('profile', { id, from: story ? 'story' : undefined, storyId: story?.id })),
        item('回忆相册', 'gallery', () => ctx.nav('gallery', { id, from: 'story', storyId: story?.id })),
        item('设置', 'gear', () => ctx.nav('settings', { from: 'story', id, storyId: story?.id })),
        item('返回故事书架', 'back', () => ctx.nav('home', {}, { dir: 'back' })),
        el('div', { class: 'notice', style: { textAlign: 'center' }, text: `${cfg.compliance.aiDisclaimer}${ctx.llm.mode === 'mock' ? '（当前为离线模拟模式）' : ''}` }),
      ),
    );
  }

  /** 设定卡: free-text facts about the player, injected into every turn. */
  function openNote() {
    const ta = el('textarea', { class: 'note-input', maxlength: String(PLAYER_NOTE_MAX), rows: '7', placeholder: '写下她可以知道的关于你的事：职业、性格、爱好、经历……例如：我是自由插画师，怕冷，喜欢深夜的便利店。', 'aria-label': '设定卡' });
    ta.value = hs.playerNote || '';
    const count = el('span', { class: 'faint', text: `${ta.value.length}/${PLAYER_NOTE_MAX}` });
    const err = el('div', { class: 'id-err', role: 'alert' });
    ta.addEventListener('input', () => (count.textContent = `${ta.value.length}/${PLAYER_NOTE_MAX}`));
    let sh;
    const saveBtn = el('button', {
      class: 'btn btn-gold btn-block',
      text: '保存设定卡',
      on: {
        click: () => {
          const r = engine.setPlayerNote(save, story.id, ta.value);
          if (!r.ok) return (err.textContent = r.errors.join('；'));
          ctx.persist();
          sh.close();
          toast('设定卡已保存，下一句对话起生效');
        },
      },
    });
    sh = sheet('设 定 卡', el('div', { class: 'note-sheet' }, el('div', { class: 'faint hint', text: `${heroine.name}会在每一轮对话里记得这些。最多 ${PLAYER_NOTE_MAX} 字。` }), ta, el('div', { class: 'note-meta' }, count), err, saveBtn));
  }

  /** Read-only view of what she remembers (story bible + episode summaries). */
  function openMemory() {
    const sections = memorySections(hs);
    const body = sections.length
      ? sections.map((s) => el('div', { class: 'mem-sec' }, el('div', { class: 'mem-title', text: s.title }), el('ul', {}, s.items.map((x) => el('li', { text: x })))))
      : [el('div', { class: 'faint', style: { textAlign: 'center', padding: '30px 0', lineHeight: '1.9' }, text: '她还没有记下什么。\n你们之间值得记住的事，会在这里慢慢出现。' })];
    sheet('她 的 记 忆', el('div', { class: 'scroll mem-list' }, el('div', { class: 'faint hint', text: '这是她的长期记忆，只读。重要的事实、约定和往期剧情会被记在这里。' }), body));
  }

  function openLog() {
    const items = hs.turns.length
      ? hs.turns.map((t) =>
          t.role === 'player'
            ? el('div', { class: 'log-item player' }, el('div', { class: 'who', text: '你' }), el('div', { text: t.text }))
            : el('div', { class: 'log-item' }, el('div', { class: 'who', text: heroine.name }), t.status ? el('div', { class: 'log-status', text: t.status }) : null, t.narration ? el('div', { class: 'nar', text: t.narration }) : null, ...(t.dialogue || []).map((d) => el('div', { text: d.who && d.who !== heroine.name ? `${d.who}：${d.text}` : d.text })), ...(t.media || []).filter((m) => m?.url).map((m) => createMediaBubble(m, { compact: true, onOpen: openChatMedia }))),
        )
      : [el('div', { class: 'faint', style: { textAlign: 'center', padding: '30px 0' }, text: '还没有对话记录' })];
    const list = el('div', { class: 'scroll' }, items);
    sheet('对 话 记 录', list);
    requestAnimationFrame(() => (list.scrollTop = list.scrollHeight));
  }

  return {
    el: root,
    async onEnter() {
      // lazy: fetch her media library entries the first time she is opened (bounded wait)
      await Promise.race([ctx.media.load(id), wait(cfg.backend.timeoutMs)]);
      refreshHud();
      const g = ctx.wallet.refreshDaily(save.wallet);
      if (g.free && turns.authority === 'local') toast(el('span', {}, '今日免费次数 ', el('b', { text: `+${g.free}` })));
      const intro = engine.enter(save, id, opts);
      ctx.persist();
      if (intro.kind === 'prologue') {
        await wait(400);
        toast(el('span', {}, '序章 ·', el('b', { text: `《${story.title}》` })));
        await play(intro.beats, { sceneTag: intro.sceneTag, moodTag: intro.moodTag, status: intro.status });
        await waitTapOnDialog();
        await play([{ type: 'narration', text: '—— 序章完。接下来，你想说什么、做什么都可以。——' }]);
      } else {
        if (intro.kind === 'opening') {
          await wait(400);
          toast(el('span', {}, '初次相遇 ·', el('b', { text: `「${intro.title}」` })));
        } else if (intro.kind === 'greeting') {
          toast(el('span', {}, el('b', { text: '今日问候' }), ' · 今天第一次聊天额外 +', String(cfg.affection.dailyFirstChatBonus), ' 好感'));
        }
        if (intro.video) stage.showMedia(intro.video); // daily greeting video, when her library has one
        await play(intro.beats, { sceneTag: intro.sceneTag, moodTag: intro.moodTag, status: intro.status, ...(intro.video ? {} : { media: intro.media }) });
      }
      if (intro.kind === 'greeting' && intro.bonus) toast(el('span', {}, '每日问候 · 获得 ', el('b', { text: `${intro.bonus}` }), ' 次对话机会'));
      if (intro.mood) toast(el('span', {}, `${heroine.name}今天：`, el('b', { text: intro.mood.name })));
      if (intro.social) {
        await playSocial({ ...intro.social, choice: null }); // the choice is offered below with the other pending ones
        refreshHud();
      }
      refreshHud();
      chips.set(intro.suggestions);
      lock(false);
      if (intro.pending) offerChoice(intro.pending);
    },
    onLeave() {
      left = true;
      mediaQueue.length = 0;
      dialog.clearVoice(); // leaving the story / chat screen stops playback
      ctx.voice?.player.stop();
      stage.destroy();
    },
  };
}
