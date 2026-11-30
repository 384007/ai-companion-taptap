/**
 * In-world status header: the slim line that opens each story reply, e.g.
 *   11月14日 周五 · 22:46 · 晴 · 香港 · 天台派对
 *
 * Engine state on the story thread: hs.world = { start: 'YYYY-MM-DD', day, minutes }.
 *   - start date/time come from the intro (startDate 'MM-DD', startTime 'HH:MM') or the scene's
 *     time-of-day window
 *   - every turn advances the clock by story.minutesPerTurn
 *   - moving to a scene whose time-of-day window does not contain the current time jumps forward
 *     to the start of that window (next day if needed)
 *   - a new episode starts on the next day
 * Weather is seeded per (story, day) so it is stable within a day and deterministic in tests; rain
 * scenes force rain, and a sad mood turns a clear sky overcast. Location comes from the scene.
 */
import { SCENES } from '../data/scenes.js';
import { hashStr, seededRandom, pick, dayKey } from '../core/util.js';

/** Time-of-day windows in minutes from midnight; end may exceed 1440 (wraps past midnight). */
export const WINDOWS = {
  morning: [390, 600],
  day: [600, 1020],
  dusk: [1020, 1170],
  evening: [1080, 1320],
  night: [1170, 1560],
  late: [1410, 1680],
};
const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const CLEAR = ['晴', '多云', '晴', '微风', '晴', '阴'];

const inWindow = (m, [a, b]) => (m >= a && m < b) || (m + 1440 >= a && m + 1440 < b);

function parseTime(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function initWorld({ intro, now = Date.now() }) {
  const scene = SCENES[intro?.sceneTag] || {};
  const year = new Date(now).getFullYear();
  const start = /^\d{2}-\d{2}$/.test(intro?.startDate || '') ? `${year}-${intro.startDate}` : dayKey(now);
  const minutes = parseTime(intro?.startTime) ?? (WINDOWS[scene.time] || WINDOWS.day)[0];
  return { start, day: 0, minutes };
}

/** Advance the clock after a turn. Mutates and returns `world`. */
export function advanceWorld(world, { sceneTag, prevSceneTag, minutesPerTurn = 6, newEpisode = false }) {
  const win = WINDOWS[SCENES[sceneTag]?.time];
  if (newEpisode) {
    world.day += 1;
    world.minutes = win ? win[0] : WINDOWS.day[0];
    return world;
  }
  world.minutes += minutesPerTurn;
  if (sceneTag !== prevSceneTag && win && !inWindow(world.minutes % 1440, win)) {
    // jump forward to the next start of the scene's window
    let target = win[0];
    while (target <= world.minutes) target += 1440;
    world.minutes = target;
  }
  while (world.minutes >= 1440) {
    world.minutes -= 1440;
    world.day += 1;
  }
  return world;
}

export function worldDate(world) {
  const [y, m, d] = world.start.split('-').map(Number);
  return new Date(y, m - 1, d + world.day);
}

export function weatherFor({ storyId, world, sceneTag, moodTag }) {
  const scene = SCENES[sceneTag] || {};
  if (scene.weather) return scene.weather;
  let w = pick(CLEAR, seededRandom(hashStr(`${storyId}|${world.start}|${world.day}`)));
  if (moodTag === 'sad' && w === '晴') w = '阴';
  return w;
}

export function locationFor(sceneTag, heroine) {
  const name = SCENES[sceneTag]?.name || '';
  const city = heroine?.city || '';
  return city && !name.includes(city) ? `${city} · ${name}` : name;
}

/** @returns {{ date, weekday, time, weather, location, text }} */
export function renderStatus({ storyId, world, sceneTag, moodTag, heroine }) {
  const dt = worldDate(world);
  const hh = String(Math.floor(world.minutes / 60)).padStart(2, '0');
  const mm = String(world.minutes % 60).padStart(2, '0');
  const date = `${dt.getMonth() + 1}月${dt.getDate()}日`;
  const weekday = WEEK[dt.getDay()];
  const time = `${hh}:${mm}`;
  const weather = weatherFor({ storyId, world, sceneTag, moodTag });
  const location = locationFor(sceneTag, heroine);
  return { date, weekday, time, weather, location, text: [`${date} ${weekday}`, time, weather, location].filter(Boolean).join(' · ') };
}
