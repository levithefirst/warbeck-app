/**
 * Sanity cap for GeckoTerminal's pool liquidity on a token that is not Real. A chart figure on an unverified
 * copy can be absurd (billions on a token nobody trades), so past these limits it is not printed as a dollar
 * amount and the page says the figure is an unverified chart outlier instead.
 */
export const LIQUIDITY_CAP_USD = 50_000_000;
/** past this much, a pool holding more than 20 times what it traded in a day is also an outlier */
export const LIQUIDITY_VOL_FLOOR_USD = 10_000_000;
export const LIQUIDITY_VOL_RATIO = 20;

export function isLiquidityOutlier(liq: number | null | undefined, vol24: number | null | undefined): boolean {
  if (liq == null || !Number.isFinite(liq)) return false;
  if (liq > LIQUIDITY_CAP_USD) return true;
  return liq > LIQUIDITY_VOL_FLOOR_USD && liq > LIQUIDITY_VOL_RATIO * Math.max(0, vol24 ?? 0);
}

/** Blank an outlier figure in place and mark it. Real tokens are left alone: CoinGecko maps those. */
export function capPool<T extends { liquidityUsd: number | null; vol24Usd: number | null; liquidityOutlier?: boolean }>(p: T, verdict: string | null | undefined): T {
  if (verdict !== "real" && isLiquidityOutlier(p.liquidityUsd, p.vol24Usd)) {
    p.liquidityUsd = null;
    p.liquidityOutlier = true;
  }
  return p;
}
