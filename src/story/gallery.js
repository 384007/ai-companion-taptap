/** Gallery / recollection: scripted scenes per heroine, unlock tracking and completion %. */

export function galleryItems(heroine, stages) {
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
      image: ev.image || heroine.portrait,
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

export function overallCompletion(heroines, save, stages) {
  let got = 0;
  let total = 0;
  for (const h of heroines) {
    const c = heroineCompletion(h, save.heroines[h.id], stages);
    got += c.got;
    total += c.total;
  }
  return { got, total, pct: total ? Math.round((got / total) * 100) : 0 };
}
