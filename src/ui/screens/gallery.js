import { el, icon } from '../dom.js';
import { createPortrait } from '../components/portrait.js';
import { createStage } from '../components/stage.js';
import { createDialogBox } from '../components/beatPlayer.js';
import { getScene } from '../../data/scenes.js';
import { galleryItems, isUnlocked, heroineCompletion, overallCompletion, heroineUnlocks } from '../../story/gallery.js';
import { RARITY_LABEL, endingRequirement, endingReached } from '../../story/endings.js';
import { introOf } from '../../story/intros.js';
import { resolveIdentity, fillBeats } from '../../story/identity.js';
import { storyCompletion } from '../../story/completion.js';

/** Where the gallery's back button goes, by the screen that opened it. */
function backTarget(params) {
  const { from, id, storyId } = params || {};
  if (from === 'storyDetail' && storyId) return ['storyDetail', { storyId }];
  if (from === 'story') return ['story', { id, storyId }];
  if (from === 'profile' && id) return ['profile', { id }];
  if (from === 'select') return ['select', {}];
  return ['home', {}];
}

function ring(pct) {
  const r = 24;
  const c = 2 * Math.PI * r;
  return el('div', {
    class: 'ring-prog',
    html: `<svg viewBox="0 0 58 58"><circle cx="29" cy="29" r="${r}" stroke="rgba(255,255,255,.1)" stroke-width="3" fill="none"/><circle cx="29" cy="29" r="${r}" stroke="url(#g)" stroke-width="3" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}" transform="rotate(-90 29 29)" style="transition:stroke-dashoffset 1s"/><defs><linearGradient id="g"><stop offset="0" stop-color="#e7a0a8"/><stop offset="1" stop-color="#f1dcae"/></linearGradient></defs></svg>`,
  });
}

export function galleryScreen(ctx, params = {}) {
  const { id } = params;
  const { cfg, heroines, save } = ctx;
  const stages = cfg.affection.stages;
  let selected = ctx.getHeroine(id) ? id : heroines[0].id;
  const overall = overallCompletion(heroines, save, stages);

  const chips = heroines.map((h) => {
    const c = heroineCompletion(h, heroineUnlocks(save, h.id), stages);
    const chip = el('button', { class: 'gal-h', 'aria-label': h.name, on: { click: () => select(h.id) } }, el('div', { class: 'av' }, createPortrait(h, { small: true })), el('div', { class: 'nm', text: h.name }), el('div', { class: 'pc', text: `${c.pct}%` }));
    chip.dataset.id = h.id;
    return chip;
  });
  const grid = el('div', { class: 'gal-grid' });
  const endWrap = el('div', { class: 'gal-endings' });

  /** Ending cards of every story of this heroine. */
  function renderEndings(h) {
    const cards = [];
    for (const st of ctx.storiesForHeroine(h.id)) {
      for (const e of st.endings || []) {
        const got = endingReached(save, st.id, e.id);
        const card = el(
          'button',
          { class: `end-card r-${e.rarity.toLowerCase()}${got ? '' : ' locked'}`, 'aria-label': got ? e.title : '未达成的结局' },
          el('div', { class: 'scene', style: { backgroundImage: getScene(e.sceneTag || introOf(st)?.sceneTag).gradient } }),
          el('div', { class: 'shade' }),
          el('span', { class: 'rarity-badge', text: e.rarity }),
          el('div', { class: 'cap' }, el('div', { class: 'k', text: `${RARITY_LABEL[e.rarity]} · 《${st.title}》` }), el('div', { class: 't', text: got ? e.title : '？？？' }), el('div', { class: 's', text: got ? e.summary : endingRequirement(e, { stages, heroine: h }) })),
          got ? el('div', { class: 'ai-badge', text: cfg.compliance.aiLabel }) : null,
        );
        if (got) card.addEventListener('click', () => ctx.nav('recollect', { id: h.id, storyId: st.id, endingId: e.id, back: { ...params } }, { dir: 'fade' }));
        cards.push(card);
      }
    }
    const comps = ctx.storiesForHeroine(h.id).map((st) => {
      const c = storyCompletion(save, st, h);
      return el('div', { class: 'story-comp' }, el('div', { class: 'nm serif', text: `《${st.title}》` }), el('div', { class: 'mini-bar' }, el('i', { style: { width: `${c.pct}%` } })), el('span', { class: c.cleared ? 'gold-2' : 'faint', text: c.cleared ? `已通关 · ${c.pct}%` : `${c.pct}%` }));
    });
    endWrap.replaceChildren(el('div', { class: 'gal-sub', text: '故 事 收 集' }), ...comps, ...(cards.length ? [el('div', { class: 'gal-sub', text: '结 局' }), ...cards] : []));
  }

  function select(hid) {
    selected = hid;
    chips.forEach((c) => c.classList.toggle('on', c.dataset.id === hid));
    const h = ctx.getHeroine(hid);
    renderEndings(h);
    const hs = heroineUnlocks(save, hid);
    grid.replaceChildren(
      ...galleryItems(h, stages).map((it, i) => {
        const open = isUnlocked(hs, it.id);
        const sc = getScene(it.sceneTag);
        const tile = el(
          'button',
          { class: `tile${i === 0 ? ' wide' : ''}${open ? '' : ' locked'}`, 'aria-label': open ? it.title : '未解锁' },
          el('div', { class: 'scene', style: { backgroundImage: sc.gradient } }),
          el('div', { style: { position: 'absolute', inset: i === 0 ? '0 0 0 45%' : '18% 0 0 0' } }, createPortrait(h, { srcs: [it.image, h.portrait, h.portraitFallback], small: true })),
          el('div', { class: 'shade' }),
          open
            ? el('div', { class: 'cap' }, el('div', { class: 'k', text: it.kind === 'opening' ? 'PROLOGUE' : `HEART · ${stages[it.stage].name}` }), el('div', { class: 't', text: it.title }))
            : el('div', { class: 'lock' }, icon('lock'), el('div', { text: it.requirement }), el('div', { text: '解锁' })),
          open ? el('div', { class: 'ai-badge', text: cfg.compliance.aiLabel }) : null,
        );
        if (open) tile.addEventListener('click', () => ctx.nav('recollect', { id: hid, itemId: it.id, back: { ...params } }, { dir: 'fade' }));
        return tile;
      }),
    );
  }

  const root = el(
    'div',
    { class: 'gallery' },
    el('div', { class: 'header' }, el('button', { class: 'icon-btn', 'aria-label': '返回', on: { click: () => ctx.nav(...backTarget(params), { dir: 'back' }) } }, icon('back')), el('div', { class: 'grow' }, el('div', { class: 'h-title', text: '回忆相册' }), el('div', { class: 'h-sub', text: 'RECOLLECTION' }))),
    el(
      'div',
      { class: 'scroll', style: { flex: '1' } },
      el('div', { class: 'gal-summary glass' }, ring(overall.pct), el('div', {}, el('div', { class: 'pct gold-text', text: `${overall.pct}%` }), el('div', { class: 'faint', style: { fontSize: '12px', letterSpacing: '.1em' }, text: `总收集 ${overall.got} / ${overall.total} · 已解锁的回忆可随时重温` }))),
      el('div', { class: 'gal-heroines' }, chips),
      grid,
      endWrap,
    ),
  );
  select(selected);
  return {
    el: root,
    onEnter() {
      chips.find((c) => c.dataset.id === selected)?.scrollIntoView({ inline: 'center', block: 'nearest' });
    },
  };
}

/** Recollection mode: replay an unlocked scripted scene on the full ADV stage. */
export function recollectScreen(ctx, { id, itemId, storyId, endingId, back = {} }) {
  const { cfg, save } = ctx;
  const h = ctx.getHeroine(id);
  let it;
  if (endingId) {
    const st = ctx.getStory(storyId);
    const e = st.endings.find((x) => x.id === endingId);
    const who = resolveIdentity(st, save.stories?.[st.id]?.identity);
    it = { title: `${e.rarity} · ${e.title}`, sceneTag: e.sceneTag || introOf(st)?.sceneTag, image: h.portrait, beats: fillBeats(e.beats, who) };
  } else it = galleryItems(h, cfg.affection.stages).find((x) => x.id === itemId);
  const stage = createStage(h, { sceneTag: it.sceneTag, particles: save.settings.particles, ambient: save.settings.ambientMotion, figureSrcs: [it.image, h.portrait, h.portraitFallback] });
  const dialog = createDialogBox({ aiLabel: cfg.compliance.aiLabel });
  const exit = () => ctx.nav('gallery', { ...back, id: back.id || id }, { dir: 'back' });
  const root = el(
    'div',
    { class: `story${save.settings.ambientMotion ? ' alive' : ''}` },
    stage.root,
    el('div', { class: 'topbar' }, el('button', { class: 'icon-btn', 'aria-label': '退出回忆', on: { click: exit } }, icon('close')), el('div', { class: 'chapter' }, el('div', { class: 'ep', text: 'RECOLLECTION' }), el('div', { class: 't', text: it.title })), el('div', { style: { width: '44px' } })),
    el('div', { class: 'spacer' }),
    dialog.root,
    el('div', { style: { height: 'calc(20px + var(--sab))' } }),
  );
  return {
    el: root,
    async onEnter() {
      const ms = cfg.ui.textSpeeds[save.settings.textSpeed] ?? cfg.ui.textSpeeds.normal;
      await dialog.play(it.beats, h, { msPerChar: ms });
      await dialog.play([{ type: 'narration', text: '—— 回忆结束 · 轻触返回相册 ——' }], h, { msPerChar: 0 });
      exit();
    },
    onLeave() {
      stage.destroy();
    },
  };
}
