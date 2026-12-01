/**
 * Validator for story data modules (src/data/stories/*.js, or remote JSON). Returns a list of problems.
 *
 * A story: { id, heroineId, no?, title, hook, cover?, synopsis, tags[], worldNotes[], roles[2-3],
 *            defaultNickname?, intros[1+] { id, title, summary?, sceneTag, beats[], starters?[],
 *            startDate?, startTime?, firstEpisode? }, endings?[] }
 * The V2.0 single `prologue { title, sceneTag, beats }` (+ top-level starters) is still accepted.
 */
import { SCENES } from '../data/scenes.js';
import { RARITIES } from './endings.js';
import { validateChoice } from './choices.js';
import { validateEpisodes } from './scripted.js';

const REQUIRED = ['id', 'heroineId', 'title', 'hook', 'synopsis', 'tags', 'worldNotes', 'roles'];

function checkBeats(beats, where, errs) {
  if (!Array.isArray(beats) || beats.length < 1) return errs.push(`${where} needs beats`);
  for (const b of beats) {
    if (b?.type === 'scene') {
      if (!SCENES[b.sceneTag]) errs.push(`${where} scene beat "${b.sceneTag}" unknown`);
    } else if (!b?.text) errs.push(`${where} beat without text`);
  }
}

function checkStarters(v, where, errs) {
  if (v !== undefined && (!Array.isArray(v) || v.length > 3 || v.some((x) => typeof x !== 'string' || !x.trim()))) errs.push(`${where} starters must be up to 3 non-empty strings`);
}
const SAFE_IMAGE = /^(?:https:\/\/|\.?\/?assets\/)/;

/**
 * @param {object} [opts.stages]  config.affection.stages — when given, ending stage ids are checked
 */
export function validateStory(s, { getHeroine, stages } = {}) {
  const errs = [];
  for (const k of REQUIRED) if (s?.[k] === undefined || s[k] === '' || s[k] === null) errs.push(`missing ${k}`);
  if (errs.length) return errs;
  if (!/^[a-z0-9-]+$/.test(s.id)) errs.push('id must be kebab-case');
  if (getHeroine && !getHeroine(s.heroineId)) errs.push(`heroine "${s.heroineId}" is not registered`);
  if (!Array.isArray(s.tags) || !s.tags.length || s.tags.length > 5) errs.push('tags needs 1-5 entries');
  if (!Array.isArray(s.worldNotes) || !s.worldNotes.length) errs.push('worldNotes needs at least one entry');
  if (String(s.hook).length > 40) errs.push('hook should be one line (<= 40 chars)');
  if (!Array.isArray(s.roles) || s.roles.length < 2 || s.roles.length > 3) errs.push('roles needs 2-3 preset options');
  else {
    const ids = new Set();
    for (const r of s.roles) {
      if (!r?.id || !r?.name || !r?.desc) errs.push(`role ${r?.id || '?'} needs id, name, desc`);
      if (r?.id === 'custom') errs.push('role id "custom" is reserved for the free-text role');
      if (ids.has(r?.id)) errs.push(`duplicate role id ${r?.id}`);
      ids.add(r?.id);
    }
  }
  // starting scenarios: intros[] (preferred) or the legacy single prologue
  if (s.intros !== undefined) {
    if (!Array.isArray(s.intros) || !s.intros.length) errs.push('intros needs at least one starting scenario');
    else {
      const ids = new Set();
      for (const it of s.intros) {
        const w = `intro ${it?.id || '?'}`;
        if (!it?.id || !/^[a-z0-9-]+$/.test(it.id)) errs.push(`${w}: id must be kebab-case`);
        if (ids.has(it?.id)) errs.push(`duplicate intro id ${it?.id}`);
        ids.add(it?.id);
        if (!it?.title) errs.push(`${w}: missing title`);
        if (!SCENES[it?.sceneTag]) errs.push(`${w}: sceneTag "${it?.sceneTag}" not in scene registry`);
        checkBeats(it?.beats, w, errs);
        checkStarters(it?.starters, w, errs);
        if (it?.startDate !== undefined && !/^\d{2}-\d{2}$/.test(it.startDate)) errs.push(`${w}: startDate must be MM-DD`);
        if (it?.startTime !== undefined && !/^\d{2}:\d{2}$/.test(it.startTime)) errs.push(`${w}: startTime must be HH:MM`);
      }
    }
  } else if (s.prologue) {
    if (!SCENES[s.prologue.sceneTag]) errs.push(`prologue.sceneTag "${s.prologue.sceneTag}" not in scene registry`);
    checkBeats(s.prologue.beats, 'prologue', errs);
  } else errs.push('missing intros (or a legacy prologue)');
  checkStarters(s.starters, 'story', errs);
  // written episodes (optional; flagship stories ship at least 3 main episodes)
  if (s.episodes !== undefined) errs.push(...validateEpisodes(s.episodes, { scenes: SCENES, validateChoice, checkBeats }));
  // endings (optional)
  if (s.endings !== undefined) {
    if (!Array.isArray(s.endings)) errs.push('endings must be an array');
    else {
      const ids = new Set();
      const stageIds = stages ? new Set(stages.map((x) => x.id)) : null;
      for (const e of s.endings) {
        const w = `ending ${e?.id || '?'}`;
        if (!e?.id || !/^[a-z0-9-]+$/.test(e.id)) errs.push(`${w}: id must be kebab-case`);
        if (ids.has(e?.id)) errs.push(`duplicate ending id ${e?.id}`);
        ids.add(e?.id);
        if (!e?.title || !e?.summary) errs.push(`${w}: needs title and summary`);
        if (!RARITIES.includes(e?.rarity)) errs.push(`${w}: rarity must be one of ${RARITIES.join('/')}`);
        checkBeats(e?.beats, w, errs);
        if (e?.sceneTag !== undefined && !SCENES[e.sceneTag]) errs.push(`${w}: sceneTag "${e.sceneTag}" unknown`);
        const c = e?.conditions;
        if (!c || typeof c !== 'object') errs.push(`${w}: needs conditions`);
        else {
          for (const k of ['minStage', 'maxStage']) if (c[k] !== undefined && stageIds && !stageIds.has(c[k])) errs.push(`${w}: unknown stage "${c[k]}"`);
          for (const k of ['flags', 'anyFlags']) if (c[k] !== undefined && (!Array.isArray(c[k]) || c[k].some((f) => typeof f !== 'string' || !f))) errs.push(`${w}: ${k} must be strings`);
          for (const k of ['minEpisode', 'minTurns']) if (c[k] !== undefined && !(Number.isInteger(c[k]) && c[k] > 0)) errs.push(`${w}: ${k} must be a positive integer`);
          if (!Object.keys(c).length) errs.push(`${w}: conditions are empty`);
        }
      }
    }
  }
  if (s.cover !== undefined && s.cover !== '' && !SAFE_IMAGE.test(String(s.cover))) errs.push('cover must be an https URL or an assets/ path');
  for (const k of ['season', 'version']) if (s[k] !== undefined && (typeof s[k] !== 'string' || !s[k] || s[k].length > 16)) errs.push(`${k} must be a label of 1-16 chars`);
  if (s.defaultNickname !== undefined && String(s.defaultNickname).length > 8) errs.push('defaultNickname max 8 chars');
  return errs;
}
