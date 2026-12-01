/**
 * Story shelf grouping. Stories are grouped by heroine (registry heroine order), and within a
 * heroine by `no`, then season label. Any number of stories per heroine is handled; nothing here
 * assumes a count.
 */
export function seasonLabel(story) {
  return [story.season, story.version].filter(Boolean).join(' · ');
}

/** @returns {{ heroine, stories }[]} — only heroines that have stories; `heroineId` filters to one. */
export function shelfGroups(stories, heroines, { heroineId = null } = {}) {
  const groups = [];
  for (const h of heroines) {
    if (heroineId && h.id !== heroineId) continue;
    const list = stories
      .filter((s) => s.heroineId === h.id)
      .sort((a, b) => (Number(a.no) || 0) - (Number(b.no) || 0) || seasonLabel(a).localeCompare(seasonLabel(b)) || a.id.localeCompare(b.id));
    if (list.length) groups.push({ heroine: h, stories: list });
  }
  return groups;
}

/** Filter chips: one per heroine with at least one story, with her story count. */
export function shelfFilters(stories, heroines) {
  return shelfGroups(stories, heroines).map((g) => ({ id: g.heroine.id, name: g.heroine.name, count: g.stories.length }));
}
