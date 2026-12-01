/** Validates a heroine data module. Used by tests and logged at boot in dev. Returns a list of problems. */
import { SCENES } from '../data/scenes.js';
import { validateChoice } from './choices.js';

/**
 * Optional gameplay fields (supplement 2): heartChoices { [heartEventId]: choice }, moods[],
 * surprises[], tensions[] (kind jealousy | misunderstanding), coldLines[], coldStart, coldRecovery.
 */
export function validateHeroinePlay(h) {
  const errs = [];
  const evIds = new Set((h.heartEvents || []).map((e) => e.id));
  for (const [k, c] of Object.entries(h.heartChoices || {})) {
    if (!evIds.has(k)) errs.push(`heartChoices.${k}: no heart event with that id`);
    errs.push(...validateChoice(c, `heartChoices.${k}`));
  }
  const ids = (list, w) => {
    const seen = new Set();
    for (const x of list || []) {
      if (!x?.id) errs.push(`${w}: entry without id`);
      if (seen.has(x?.id)) errs.push(`${w}: duplicate id ${x?.id}`);
      seen.add(x?.id);
    }
  };
  ids(h.moods, 'moods');
  for (const m of h.moods || []) if (!m.name || !m.prompt) errs.push(`mood ${m.id}: needs name and prompt`);
  ids(h.surprises, 'surprises');
  for (const s of h.surprises || []) {
    if (!s.beats?.length) errs.push(`surprise ${s.id}: needs beats`);
    if (s.choice) errs.push(...validateChoice(s.choice, `surprise ${s.id}`));
  }
  ids(h.tensions, 'tensions');
  for (const t of h.tensions || []) {
    if (!['jealousy', 'misunderstanding'].includes(t.kind)) errs.push(`tension ${t.id}: kind must be jealousy or misunderstanding`);
    if (!t.keywords?.length) errs.push(`tension ${t.id}: needs trigger keywords`);
    if (!t.beats?.length) errs.push(`tension ${t.id}: needs beats`);
    if (t.choice) errs.push(...validateChoice(t.choice, `tension ${t.id}`));
  }
  return errs;
}

const REQUIRED = ['id', 'no', 'name', 'age', 'job', 'personality', 'summary', 'background', 'portrait', 'voice', 'likes', 'dislikes', 'affectionHints', 'goal', 'secret', 'personaCard', 'opening', 'heartEvents', 'dailyGreetings', 'mockLines', 'episodeSeeds'];

export function validateHeroine(h, stageCount = 5) {
  const errs = [];
  for (const k of REQUIRED) if (h?.[k] === undefined || h[k] === '') errs.push(`missing ${k}`);
  if (errs.length) return errs;
  if (!/^[a-z0-9-]+$/.test(h.id)) errs.push('id must be kebab-case');
  if (h.age < 18) errs.push('all characters must be adults');
  if (!SCENES[h.opening.sceneTag]) errs.push(`opening.sceneTag "${h.opening.sceneTag}" not in scene registry`);
  if (!(h.opening.beats?.length >= 3 && h.opening.beats.length <= 6)) errs.push('opening needs 3-5 beats');
  for (const t of h.scenes || []) if (!SCENES[t]) errs.push(`unknown scene "${t}"`);
  const stagesCovered = new Set(h.heartEvents.map((e) => e.stage));
  for (let i = 1; i < stageCount; i++) if (!stagesCovered.has(i)) errs.push(`no heart event for stage ${i}`);
  for (const e of h.heartEvents) {
    if (!SCENES[e.sceneTag]) errs.push(`heart event ${e.id} unknown scene "${e.sceneTag}"`);
    if (!e.beats?.length) errs.push(`heart event ${e.id} has no beats`);
  }
  if (h.dailyGreetings.length < stageCount) errs.push('dailyGreetings needs one line per stage');
  for (const m of ['happy', 'shy', 'annoyed', 'thoughtful', 'neutral']) if (!h.mockLines[m]?.length) errs.push(`mockLines.${m} empty`);
  errs.push(...validateHeroinePlay(h));
  if (h.avatar !== undefined && !/^(?:https:\/\/|\.?\/?assets\/)/.test(String(h.avatar))) errs.push('avatar must be an https URL or an assets/ path');
  for (const e of h.heartEvents) if (e.media !== undefined && (typeof e.media !== 'string' || !e.media)) errs.push(`heart event ${e.id}: media must be a library id`);
  for (const k of ['photos', 'videos']) if (h[k] !== undefined && !Array.isArray(h[k])) errs.push(`${k} must be an array`);
  return errs;
}
