/**
 * Player identity per story: what she calls you (nickname) and your role in her world (one of the
 * story's 2-3 preset roles, or a free-text custom role). Stored on the story thread as
 *   identity: { nickname, roleId, customRole, skipped }
 * and rendered into the system prompt of every turn (see promptBuilder.renderStoryContext).
 */
import { truncate } from '../core/util.js';

export const NICKNAME_MAX = 8;
export const CUSTOM_ROLE_MAX = 40;
export const CUSTOM_ROLE_ID = 'custom';

const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>{}]/g, '').replace(/\s+/g, ' ').trim();

export function defaultIdentity(story) {
  return { nickname: story.defaultNickname || '你', roleId: story.roles?.[0]?.id || '', customRole: '', skipped: true };
}

/**
 * Validate and normalise user input from the setup screen.
 * @param {object} filters  compliance filters ({ input.check }) — blocked text is rejected
 * @returns {{ ok: boolean, identity: object, errors: string[] }}
 */
export function normalizeIdentity(story, input = {}, filters = null) {
  const def = defaultIdentity(story);
  const errors = [];
  let nickname = clean(input.nickname);
  if (!nickname) nickname = def.nickname;
  if (nickname.length > NICKNAME_MAX) errors.push(`称呼最多 ${NICKNAME_MAX} 个字`);
  let roleId = input.roleId || def.roleId;
  let customRole = clean(input.customRole);
  if (roleId === CUSTOM_ROLE_ID) {
    if (!customRole) errors.push('请填写你的自定义身份，或选择一个预设身份');
    if (customRole.length > CUSTOM_ROLE_MAX) errors.push(`自定义身份最多 ${CUSTOM_ROLE_MAX} 个字`);
  } else {
    if (!story.roles.some((r) => r.id === roleId)) roleId = def.roleId;
    customRole = '';
  }
  if (filters) {
    if (!filters.input.check(nickname).ok) errors.push('这个称呼不适合本作，换一个吧');
    if (customRole && !filters.input.check(customRole).ok) errors.push('这个身份描述不适合本作，换一个吧');
  }
  const identity = { nickname: truncate(nickname, NICKNAME_MAX + 1), roleId, customRole: truncate(customRole, CUSTOM_ROLE_MAX + 1), skipped: Boolean(input.skipped) };
  return { ok: errors.length === 0, identity, errors };
}

/** Identity resolved against the story data, ready for prompts and templates. */
export function resolveIdentity(story, identity) {
  const id = identity || defaultIdentity(story);
  if (id.roleId === CUSTOM_ROLE_ID && id.customRole) {
    return { nickname: id.nickname || defaultIdentity(story).nickname, roleId: CUSTOM_ROLE_ID, roleName: id.customRole, roleDesc: '', custom: true };
  }
  const role = story.roles.find((r) => r.id === id.roleId) || story.roles[0];
  return { nickname: id.nickname || defaultIdentity(story).nickname, roleId: role.id, roleName: role.name, roleDesc: role.desc || '', custom: false };
}

/** Replace {{nickname}} / {{role}} tokens in scripted text. */
export function fillTokens(text, resolved) {
  if (!resolved) return String(text ?? '');
  return String(text ?? '')
    .replace(/\{\{\s*nickname\s*\}\}/g, resolved.nickname)
    .replace(/\{\{\s*role\s*\}\}/g, resolved.roleName);
}

export function fillBeats(beats, resolved) {
  return (beats || []).map((b) => (b.text ? { ...b, text: fillTokens(b.text, resolved) } : { ...b }));
}

/**
 * Player note（设定卡）: free-text facts the player writes about themselves, per story save.
 * Stored as hs.playerNote and injected into the prompt every turn next to nickname and role.
 */
export const PLAYER_NOTE_MAX = 500;

/** @returns {{ ok: boolean, note: string, errors: string[] }} */
export function normalizePlayerNote(text, filters = null) {
  const note = String(text ?? '')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f<>{}]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const errors = [];
  if (note.length > PLAYER_NOTE_MAX) errors.push(`设定卡最多 ${PLAYER_NOTE_MAX} 个字`);
  if (note && filters && !filters.input.check(note).ok) errors.push('设定卡里有不适合本作的内容，修改一下吧');
  return { ok: errors.length === 0, note, errors };
}
