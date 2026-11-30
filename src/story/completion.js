/**
 * Per-story collection progress. A story's collectibles are: the prologue, each heart event
 * completed in this story, each main written episode completed, and each ending reached.
 * A story is "cleared" when its main ending (the one marked `main: true`, else the rarest) is reached.
 */
import { RARITIES } from './endings.js';
import { mainEpisodes } from './scripted.js';

export function mainEnding(story) {
  const list = story?.endings || [];
  return list.find((e) => e.main) || [...list].sort((a, b) => RARITIES.indexOf(b.rarity) - RARITIES.indexOf(a.rarity))[0] || null;
}

export function storyCompletion(save, story, heroine) {
  const hs = save?.stories?.[story.id];
  const hearts = heroine?.heartEvents || [];
  const eps = mainEpisodes(story);
  const ends = story.endings || [];
  const parts = {
    prologue: { got: hs?.openingSeen ? 1 : 0, total: 1 },
    heart: { got: hearts.filter((e) => hs?.events?.[e.id]?.done).length, total: hearts.length },
    episodes: { got: eps.filter((e) => hs?.scriptLog?.[e.id]?.outcome === 'complete').length, total: eps.length },
    endings: { got: ends.filter((e) => hs?.endings?.some((x) => x.id === e.id)).length, total: ends.length },
  };
  const got = Object.values(parts).reduce((n, p) => n + p.got, 0);
  const total = Object.values(parts).reduce((n, p) => n + p.total, 0);
  const main = mainEnding(story);
  return { got, total, pct: total ? Math.round((got / total) * 100) : 0, parts, cleared: Boolean(main && hs?.endings?.some((x) => x.id === main.id)), mainEndingId: main?.id || null };
}
