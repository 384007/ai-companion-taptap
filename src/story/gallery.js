/** Gallery / recollection: scripted scenes per heroine, unlock tracking and completion %. */

/**
 * @param {(id:string)=>object|null} [resolveMedia]  library lookup: heart events reference media ids
 *   (`ev.media`); the legacy `ev.image` path is still honoured.
 */
export function galleryItems(heroine, stages, resolveMedia = null) {
  const items = [
    {
      id: `${heroine.id}:opening`,
      kind: 'opening',
      title: heroine.opening.title,
      sceneTag: heroine.opening.sceneTag,
      image: heroine.portrait,
      beats: heroine.opening.beats,
      requirement: '初次相遇',
    },
  ];
  for (const ev of heroine.heartEvents || []) {
    items.push({
      id: `${heroine.id}:${ev.id}`,
      kind: 'heart',
      stage: ev.stage,
      title: ev.title,
      sceneTag: ev.sceneTag,
      media: ev.media || null,
      image: (ev.media && resolveMedia?.(ev.media)?.url) || ev.image || heroine.portrait,
      beats: ev.beats,
      requirement: `好感度达到 ${stages[ev.stage]?.min ?? '?'}「${stages[ev.stage]?.name ?? ''}」`,
    });
  }
  return items;
}

export function isUnlocked(hs, itemId) {
  return Boolean(hs?.unlocked?.includes(itemId));
}

export function unlock(hs, itemId) {
  if (!hs.unlocked.includes(itemId)) {
    hs.unlocked.push(itemId);
    return true;
  }
  return false;
}

export function heroineCompletion(heroine, hs, stages) {
  const items = galleryItems(heroine, stages);
  const got = items.filter((it) => isUnlocked(hs, it.id)).length;
  return { got, total: items.length, pct: items.length ? Math.round((got / items.length) * 100) : 0 };
}

/**
 * Gallery unlocks are per heroine across every thread: the character-mode thread
 * (save.heroines[id]) and all story-mode threads of her stories (save.stories[*]).
 * Returns an hs-like { unlocked } object, or undefined when she was never met.
 */
export function heroineUnlocks(save, heroineId) {
  const threads = [save?.heroines?.[heroineId], ...Object.values(save?.stories || {}).filter((t) => t?.heroineId === heroineId)].filter(Boolean);
  if (!threads.length) return undefined;
  return { unlocked: [...new Set(threads.flatMap((t) => t.unlocked || []))] };
}

export function overallCompletion(heroines, save, stages) {
  let got = 0;
  let total = 0;
  for (const h of heroines) {
    const c = heroineCompletion(h, heroineUnlocks(save, h.id), stages);
    got += c.got;
    total += c.total;
  }
  return { got, total, pct: total ? Math.round((got / total) * 100) : 0 };
}
