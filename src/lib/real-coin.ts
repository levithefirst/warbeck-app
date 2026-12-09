/**
 * The real coin behind a name: its Solana mint, the chains it lives on, market facts for any mint,
 * and the address-poisoning check. Reusable by any view.
 */
import { chainName } from "./check";
import { fetchJson } from "./http";
import { chainsOf, solanaMint } from "./match";
import { coinIndex } from "./sources/coin-index";
import type { Coin } from "./types";

export { solanaMint as realSolanaMint };

/** Chain names other than Solana, from CoinGecko platforms ("Ethereum", "BNB Chain"). */
export function otherChains(platforms: Record<string, string> | undefined): string[] {
  return chainsOf(platforms)
    .filter((c) => c !== "solana")
    .map(chainName);
}

/** First 4, middle, last 4: how the card prints a mint so the ends stand out. */
export function endsOf(mint: string, n = 4): { head: string; middle: string; tail: string } {
  if (mint.length <= n * 2) return { head: mint, middle: "", tail: "" };
  return { head: mint.slice(0, n), middle: mint.slice(n, -n), tail: mint.slice(-n) };
}

export interface Poison {
  coin: Pick<Coin, "id" | "name" | "symbol">;
  realMint: string;
}

/** Every listed Solana mint keyed by its first 4 and last 4 characters. Built once per coin list. */
const byEnds = new WeakMap<Coin[], Map<string, Coin[]>>();
function endsIndex(coins: Coin[]): Map<string, Coin[]> {
  let m = byEnds.get(coins);
  if (m) return m;
  m = new Map();
  for (const c of coins) {
    const s = solanaMint(c.platforms);
    if (!s || s.length < 32) continue;
    const k = s.slice(0, 4) + s.slice(-4);
    const list = m.get(k);
    if (list) list.push(c);
    else m.set(k, [c]);
  }
  byEnds.set(coins, m);
  return m;
}

/**
 * Address poisoning: a mint that starts and ends with the same 4 characters as a listed coin's real
 * Solana mint, but is not it. Null when it is the real one itself, or matches nothing.
 */
export function poisonMatch(mint: string, coins: Coin[] = coinIndex().coins): Poison | null {
  if (mint.length < 32) return null;
  const hits = endsIndex(coins).get(mint.slice(0, 4) + mint.slice(-4)) ?? [];
  if (hits.some((c) => solanaMint(c.platforms) === mint)) return null;
  const c = hits[0];
  return c ? { coin: { id: c.id, name: c.name, symbol: c.symbol }, realMint: solanaMint(c.platforms)! } : null;
}

export interface MarketFacts {
  mint: string;
  name: string;
  symbol: string;
  decimals: number | null;
  priceUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  /** liquidity across its pools as charts show it (GeckoTerminal total_reserve_in_usd) */
  liquidityUsd: number | null;
  cgId: string | null;
  url: string;
  fetchedAt: string;
}

const num = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);

export function marketFactsOf(mint: string, json: unknown, url: string, fetchedAt: string): MarketFacts | null {
  const a = (json as { data?: { attributes?: Record<string, unknown> } })?.data?.attributes;
  if (!a) return null;
  return {
    mint,
    name: String(a.name ?? ""),
    symbol: String(a.symbol ?? ""),
    decimals: num(a.decimals),
    priceUsd: num(a.price_usd),
    marketCapUsd: num(a.market_cap_usd),
    fdvUsd: num(a.fdv_usd),
    liquidityUsd: num(a.total_reserve_in_usd),
    cgId: (a.coingecko_coin_id as string) ?? null,
    url,
    fetchedAt,
  };
}

/** GeckoTerminal's token record (keyless): price, market cap, FDV, decimals and liquidity for any Solana mint. */
export async function marketFacts(mint: string): Promise<MarketFacts | null> {
  const url = `https://api.geckoterminal.com/api/v2/networks/solana/tokens/${mint}`;
  try {
    const r = await fetchJson<unknown>(url, { ttlMs: 120_000, retries: 1, timeoutMs: 6_000 });
    return marketFactsOf(mint, r.data, url, r.fetchedAt);
  } catch {
    return null;
  }
}
