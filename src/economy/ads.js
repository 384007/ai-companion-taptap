/**
 * Rewarded-ads provider INTERFACE.
 *
 *   interface AdsProvider {
 *     name: string
 *     isAvailable(placement: string): Promise<boolean>
 *     show(placement: string): Promise<{ rewarded: boolean, reason?: string }>
 *   }
 *
 * V1.0 ships the stub below. The TapTap rewarded-video SDK will be wrapped in an object with the
 * same shape (e.g. createTapTapAdsProvider) and selected in createAdsProvider — callers do not change.
 */
export function createStubAdsProvider({ durationMs = 1500, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), fail = false } = {}) {
  return {
    name: 'stub',
    async isAvailable() {
      return true;
    },
    async show() {
      if (durationMs) await sleep(durationMs);
      return fail ? { rewarded: false, reason: 'closed_early' } : { rewarded: true };
    },
  };
}

export function createAdsProvider(economyCfg) {
  // Future: if (globalThis.tap?.createRewardedVideoAd) return createTapTapAdsProvider(...)
  return createStubAdsProvider({ durationMs: economyCfg.stubAdDurationMs });
}
