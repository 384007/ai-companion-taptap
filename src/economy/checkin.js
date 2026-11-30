/**
 * Daily check-in for turns. save.checkin = { lastDay, streak, total }.
 * Checking in on consecutive calendar days grows the streak; the reward follows
 * economy.checkinRewards by streak day (cycling every N days). Missing a day restarts at day 1.
 * Turns go to the local wallet's bonus bucket; in server mode the caller also reports it.
 */
import { dayKey } from '../core/util.js';

const DAY = 24 * 3600 * 1000;

export function checkinState(save) {
  if (!save.checkin || typeof save.checkin !== 'object') save.checkin = { lastDay: '', streak: 0, total: 0 };
  return save.checkin;
}

/** What today's check-in would give, without changing anything. */
export function checkinPreview(save, economyCfg, now = Date.now()) {
  const c = checkinState(save);
  const today = dayKey(now);
  const rewards = economyCfg.checkinRewards;
  if (c.lastDay === today) return { done: true, streak: c.streak, reward: 0, tomorrow: rewards[c.streak % rewards.length] };
  const continues = c.lastDay === dayKey(now - DAY);
  const streak = continues ? c.streak + 1 : 1;
  return { done: false, streak, reward: rewards[(streak - 1) % rewards.length], tomorrow: rewards[streak % rewards.length] };
}

export function checkIn(save, economyCfg, now = Date.now()) {
  const pre = checkinPreview(save, economyCfg, now);
  if (pre.done) return { ok: false, reason: 'already', ...pre };
  const c = checkinState(save);
  c.lastDay = dayKey(now);
  c.streak = pre.streak;
  c.total += 1;
  save.wallet.bonus = (save.wallet.bonus || 0) + pre.reward;
  return { ok: true, granted: pre.reward, streak: c.streak, tomorrow: pre.tomorrow };
}
