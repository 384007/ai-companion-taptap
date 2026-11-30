/**
 * Starting scenarios (intros). A story may define several `intros[]`; the player picks one on the
 * detail page before the prologue. Each intro: { id, title, summary?, sceneTag, beats[],
 * starters?[], startDate?: 'MM-DD', startTime?: 'HH:MM', firstEpisode? }.
 *
 * Legacy shape (V2.0 and remote data): a single `prologue { title, sceneTag, beats }` plus
 * top-level `starters` / `firstEpisode`. It is read as one intro with id 'main'.
 */
export const LEGACY_INTRO_ID = 'main';

export function introsOf(story) {
  if (!story) return [];
  if (Array.isArray(story.intros) && story.intros.length) return story.intros;
  if (story.prologue) {
    return [
      {
        id: LEGACY_INTRO_ID,
        title: story.prologue.title || '序章',
        summary: story.prologue.summary || '',
        sceneTag: story.prologue.sceneTag,
        beats: story.prologue.beats || [],
        starters: story.starters,
        firstEpisode: story.firstEpisode,
        startDate: story.prologue.startDate,
        startTime: story.prologue.startTime,
      },
    ];
  }
  return [];
}

/** The chosen intro, falling back to the first one. */
export function introOf(story, introId) {
  const list = introsOf(story);
  return list.find((i) => i.id === introId) || list[0] || null;
}

export function startersOf(story, intro) {
  return intro?.starters ?? story?.starters ?? [];
}
