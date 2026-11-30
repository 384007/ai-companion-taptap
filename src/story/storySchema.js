/**
 * Validator for story data modules (src/data/stories/*.js, or remote JSON). Returns a list of problems.
 *
 * A story: { id, heroineId, no?, title, hook, cover?, synopsis, tags[], worldNotes[], roles[2-3],
 *            defaultNickname?, prologue { title, sceneTag, beats[] }, starters?[], firstEpisode? }
 */
import { SCENES } from '../data/scenes.js';

const REQUIRED = ['id', 'heroineId', 'title', 'hook', 'synopsis', 'tags', 'worldNotes', 'roles', 'prologue'];
const SAFE_IMAGE = /^(?:https:\/\/|\.?\/?assets\/)/;

export function validateStory(s, { getHeroine } = {}) {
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
  const p = s.prologue || {};
  if (!SCENES[p.sceneTag]) errs.push(`prologue.sceneTag "${p.sceneTag}" not in scene registry`);
  if (!Array.isArray(p.beats) || p.beats.length < 1) errs.push('prologue needs world beats (the heroine opening is appended)');
  else for (const b of p.beats) {
    if (b?.type === 'scene') {
      if (!SCENES[b.sceneTag]) errs.push(`prologue scene beat "${b.sceneTag}" unknown`);
    } else if (!b?.text) errs.push('prologue beat without text');
  }
  if (s.starters !== undefined && (!Array.isArray(s.starters) || s.starters.length > 3 || s.starters.some((x) => typeof x !== 'string' || !x.trim()))) errs.push('starters must be up to 3 non-empty strings');
  if (s.cover !== undefined && s.cover !== '' && !SAFE_IMAGE.test(String(s.cover))) errs.push('cover must be an https URL or an assets/ path');
  if (s.defaultNickname !== undefined && String(s.defaultNickname).length > 8) errs.push('defaultNickname max 8 chars');
  return errs;
}
