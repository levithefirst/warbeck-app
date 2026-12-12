/**
 * CoinGecko's trending coins (/search/trending), each with what the bundled CoinGecko coin map says about
 * Solana: the real mint when CoinGecko maps one, else that no real one is on Solana (so any Solana token with
 * the name is a copy). No pool search here; the full count is one tap away on the coin's own page.
 * Uses the CoinGecko key when the environment has one, keyless otherwise. Never logs the key.
 */
import { coingeckoBase, coingeckoHeaders, publicUrl } from "../config";
import { fetchJson } from "../http";
import { coinIndex } from "../sources/coin-index";
import { solanaMint } from "../match";
import type { Receipt } from "../types";

export const TRENDING_MAX = 7;
export const TRENDING_PAGE = "https://www.coingecko.com/en/highlights/trending-crypto";

export interface TrendingCoin {
  id: string;
  name: string;
  symbol: string;
  rank: number | null;
  /** the Solana mint CoinGecko maps to this coin, or null when it has none */
  solanaMint: string | null;
}

export interface Trending {
  coins: TrendingCoin[];
  receipt: Receipt;
}

interface Raw {
  coins?: Array<{ item?: { id?: string; name?: string; symbol?: string; market_cap_rank?: number | null } }>;
}

export function trendingOf(raw: Raw, receipt: Receipt, mints: (id: string) => string | null): Trending {
  const coins: TrendingCoin[] = [];
  for (const c of raw.coins ?? []) {
    const i = c.item;
    if (!i?.id || !i.name) continue;
    coins.push({ id: i.id, name: i.name, symbol: (i.symbol ?? "").toUpperCase(), rank: typeof i.market_cap_rank === "number" ? i.market_cap_rank : null, solanaMint: mints(i.id) });
    if (coins.length >= TRENDING_MAX) break;
  }
  return { coins, receipt };
}

export async function liveTrending(): Promise<Trending | null> {
  const url = `${coingeckoBase()}/search/trending`;
  try {
    const r = await fetchJson<Raw>(url, { ttlMs: 10 * 60_000, retries: 1, timeoutMs: 8_000, headers: coingeckoHeaders() });
    const pub = publicUrl(url);
    const receipt: Receipt = { id: "cg-trending", label: "src.cg_trending", url: pub, fetchedAt: r.fetchedAt, mode: "live", ...(pub !== url ? { keyed: true } : {}) };
    const byId = new Map(coinIndex().coins.map((c) => [c.id, c]));
    return trendingOf(r.data, receipt, (id) => solanaMint(byId.get(id)?.platforms));
  } catch {
    return null;
  }
}
