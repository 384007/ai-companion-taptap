/** Validates a heroine data module. Used by tests and logged at boot in dev. Returns a list of problems. */
import { SCENES } from '../data/scenes.js';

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
  return errs;
}
