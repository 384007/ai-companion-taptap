/**
 * Turns wallet. Operates on the plain `save.wallet` object so it persists with the save.
 *   free  — daily grant, reset (not stacked) each calendar day
 *   bonus — first-ever bonus + ad rewards; never expires; spent after free turns
 */
import { dayKey } from '../core/util.js';

export function createWallet(cfg, { now = () => Date.now() } = {}) {
  const today = () => dayKey(now());

  return {
    /** Apply the daily grant (idempotent per day). Returns what was granted. */
    refreshDaily(w) {
      const granted = { free: 0, bonus: 0 };
      if (w.lastGrantDay !== today()) {
        w.free = cfg.dailyFreeTurns;
        w.lastGrantDay = today();
        granted.free = cfg.dailyFreeTurns;
      }
      if (!w.firstEverGranted) {
        w.bonus = (w.bonus || 0) + cfg.firstEverBonusTurns;
        w.firstEverGranted = true;
        granted.bonus = cfg.firstEverBonusTurns;
      }
      if (w.adsDay !== today()) {
        w.adsDay = today();
        w.adsToday = 0;
      }
      return granted;
    },
    balance(w) {
      return (w.free || 0) + (w.bonus || 0);
    },
    /** Spend `n` turns. Returns a receipt for refunds, or null when the balance is insufficient. */
    spend(w, n = cfg.costPerMessage) {
      this.refreshDaily(w);
      if (this.balance(w) < n) return null;
      const fromFree = Math.min(w.free, n);
      w.free -= fromFree;
      w.bonus -= n - fromFree;
      return { free: fromFree, bonus: n - fromFree };
    },
    refund(w, receipt) {
      if (!receipt) return;
      w.free += receipt.free;
      w.bonus += receipt.bonus;
    },
    adsLeft(w) {
      this.refreshDaily(w);
      return Math.max(0, cfg.adDailyCap - (w.adsToday || 0));
    },
    /** Show a rewarded ad through the provider interface and grant turns on success. */
    async grantFromAd(w, ads, placement = 'turns_empty') {
      if (this.adsLeft(w) <= 0) return { ok: false, reason: 'daily_cap', granted: 0 };
      if (!(await ads.isAvailable(placement))) return { ok: false, reason: 'unavailable', granted: 0 };
      const res = await ads.show(placement);
      if (!res?.rewarded) return { ok: false, reason: res?.reason || 'not_rewarded', granted: 0 };
      w.adsToday += 1;
      w.bonus += cfg.adRewardTurns;
      return { ok: true, granted: cfg.adRewardTurns };
    },
  };
}
