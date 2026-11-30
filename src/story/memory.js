/**
 * Memory visibility: the long-term memory of a thread (tier c, the story bible, plus closed episode
 * summaries), grouped for the read-only memory panel on the story screen. No DOM, no mutation.
 */
export function memorySections(hs) {
  const b = hs?.bible || {};
  const flags = Object.keys(b.flags || {}).filter((k) => !b.facts?.includes(k));
  const sections = [
    { id: 'facts', title: '她记得的事', items: [...(b.facts || []), ...flags] },
    { id: 'promises', title: '你们的约定', items: [...(b.promises || [])] },
    { id: 'relationships', title: '关系', items: [...(b.relationships || [])] },
    { id: 'openHooks', title: '悬而未决', items: [...(b.openHooks || [])] },
    { id: 'episodes', title: '往期剧集', items: (hs?.episodes || []).map((e) => `第${e.index}话「${e.title}」：${e.summary}`) },
    { id: 'chronicle', title: '更早以前', items: b.chronicle ? b.chronicle.split('｜').filter(Boolean) : [] },
  ];
  return sections.filter((s) => s.items.length);
}

export function memoryCount(hs) {
  return memorySections(hs).reduce((n, s) => n + s.items.length, 0);
}
