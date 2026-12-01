/**
 * MOCK media library: a small sample library per heroine, derived from her data and the existing
 * scene art, so every media code path runs offline. Served by the mock backend's fetchMedia().
 * Production libraries come from the server and are expected to hold 100+ entries per heroine.
 *
 *   - one photo per scene she uses (opening scene free, the rest discovered in play or by stage)
 *   - one photo per heart event (unlock heart-event, id `${heroineId}-${eventId}`, which is what
 *     heroine.heartEvents[].media references)
 *   - one photo per ending of her stories (unlock ending)
 *   - one daily-greeting video (use 'greeting')
 */
import { sceneImage } from './scenes.js';

const MOODS = ['neutral', 'happy', 'shy', 'thoughtful'];

export function sampleLibrary(heroine, stories = []) {
  if (!heroine) return { photos: [], videos: [] };
  const scenes = [...new Set([heroine.opening?.sceneTag, ...(heroine.scenes || [])].filter(Boolean))];
  const photos = scenes.map((scene, i) => ({
    id: `${heroine.id}-p-${scene}`,
    kind: 'photo',
    url: sceneImage(scene),
    scene,
    mood: MOODS[i % MOODS.length],
    unlock: i === 0 ? 'free' : i % 3 === 0 ? `stage:${Math.min(4, Math.ceil(i / 3))}` : 'gallery',
    title: `${heroine.name} · ${scene}`,
  }));
  for (const ev of heroine.heartEvents || []) {
    photos.push({ id: `${heroine.id}-${ev.id}`, kind: 'photo', url: sceneImage(ev.sceneTag), scene: ev.sceneTag, mood: 'shy', unlock: 'heart-event', ref: ev.id, title: ev.title });
  }
  for (const st of stories.filter((s) => s.heroineId === heroine.id)) {
    for (const e of st.endings || []) photos.push({ id: `${heroine.id}-end-${e.id}`, kind: 'photo', url: sceneImage(e.sceneTag || heroine.opening.sceneTag), scene: e.sceneTag || heroine.opening.sceneTag, mood: 'happy', unlock: `ending:${e.id}`, title: e.title });
  }
  const videos = [{ id: `${heroine.id}-v-greeting`, kind: 'video', url: `assets/media/${heroine.id}-greeting.mp4`, poster: sceneImage(heroine.opening.sceneTag), scene: heroine.opening.sceneTag, mood: 'happy', unlock: 'free', use: 'greeting', title: '今日问候' }];
  return { photos, videos };
}
