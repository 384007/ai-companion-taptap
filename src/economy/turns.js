/**
 * Turn gate: who decides whether a chat turn may be spent.
 *
 *   'local'  — mock mode / V1 behaviour: the local wallet (economy/wallet.js) is the authority.
 *   'server' — live mode: the gateway checks turns. The client does not block or deduct locally;
 *              a "turns exhausted" reply from the chat endpoint becomes NO_TURNS in the engine and
 *              the UI opens the rewarded-ads / refill flow. The last balance the server reported
 *              (X-Turns-Remaining header or the exhausted payload) is shown in the HUD.
 *
 * Rewarded ads always run through the local wallet (daily cap + ad provider). In server mode the
 * reward is also reported to the backend (`reportAdReward`), which credits the account.
 */
export function createTurnsGate({ authority = 'local', wallet, cost = 1 }) {
  let serverBalance = null; // unknown until the server reports it
  const server = authority === 'server';

  return {
    authority,
    /** Number to display; null when the server has not reported a balance yet. */
    balance(save) {
      return server ? serverBalance : wallet.balance(save.wallet);
    },
    /** Returns a receipt, or null when the local wallet is empty. Server mode never blocks locally. */
    spend(save, n = cost) {
      if (server) return { server: true };
      return wallet.spend(save.wallet, n);
    },
    refund(save, receipt) {
      if (!receipt || receipt.server) return;
      wallet.refund(save.wallet, receipt);
    },
    noteServerBalance(n) {
      if (server && Number.isFinite(Number(n))) serverBalance = Number(n);
    },
    adsLeft(save) {
      return wallet.adsLeft(save.wallet);
    },
    /** Play a rewarded ad; in server mode also report it so the backend credits the turns. */
    async grantFromAd(save, ads, placement, { backend, playerId } = {}) {
      const r = await wallet.grantFromAd(save.wallet, ads, placement);
      if (!r.ok || !server || !backend) return r;
      try {
        const rep = await backend.reportAdReward(playerId, placement);
        if (Number.isFinite(rep?.balance)) serverBalance = rep.balance;
        else if (serverBalance !== null) serverBalance += r.granted;
        return { ...r, reported: Boolean(rep?.ok), unsupported: Boolean(rep?.unsupported) };
      } catch (err) {
        return { ...r, reported: false, reportError: err?.message || String(err) };
      }
    },
  };
}
