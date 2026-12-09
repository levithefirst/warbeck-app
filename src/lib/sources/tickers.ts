import type { Ticker } from "../types";

interface RawTicker {
  base: string;
  target: string;
  market: { name: string; identifier?: string };
  trust_score?: string | null;
  converted_volume?: { usd?: number };
  trade_url?: string | null;
  is_stale?: boolean;
  is_anomaly?: boolean;
}

/** CoinGecko's own trust grade first (green, yellow, red, none), busiest second. */
const TRUST_RANK = (t: string | null) => (t === "green" ? 3 : t === "yellow" ? 2 : t === "red" ? 1 : 0);

/** CoinGecko's exchange ranking, top 100: exchange id to its place. */
export interface ExchangeRanks {
  ranks: Map<string, number>;
  receiptId: string;
}

export function parseExchangeRanks(raw: unknown, receiptId: string): ExchangeRanks {
  const ranks = new Map<string, number>();
  const list = Array.isArray(raw) ? (raw as Array<{ id?: string; trust_score_rank?: number | null }>) : [];
  list.forEach((e, i) => {
    if (e?.id) ranks.set(e.id, typeof e.trust_score_rank === "number" ? e.trust_score_rank : i + 1);
  });
  return { ranks, receiptId };
}

/**
 * Up to five exchanges, one row each (its busiest pair), skipping stale and anomalous markets.
 * Order: CoinGecko's own trust grade for the market where given, then exchanges in CoinGecko's top 100
 * (best placed first), then the rest by volume.
 */
export function parseTickers(raw: unknown, receiptId: string, max = 5, ex: ExchangeRanks | null = null): Ticker[] {
  const list = ((raw as { tickers?: RawTicker[] })?.tickers ?? []).filter((t) => t?.market?.name && !t.is_stale && !t.is_anomaly);
  const byExchange = new Map<string, Ticker>();
  for (const t of list) {
    const vol = typeof t.converted_volume?.usd === "number" ? t.converted_volume.usd : null;
    const prev = byExchange.get(t.market.name);
    if (prev && (prev.volUsd ?? 0) >= (vol ?? 0)) continue;
    const url = typeof t.trade_url === "string" && /^https:\/\//.test(t.trade_url) ? t.trade_url : null;
    const exRank = (t.market.identifier && ex?.ranks.get(t.market.identifier)) || null;
    byExchange.set(t.market.name, {
      exchange: t.market.name,
      pair: `${t.base}/${t.target}`,
      trust: t.trust_score ?? null,
      volUsd: vol,
      url,
      receiptId,
      exRank,
      ...(exRank && ex ? { exRankReceiptId: ex.receiptId } : {}),
    });
  }
  const place = (x: Ticker) => x.exRank ?? Number.POSITIVE_INFINITY;
  return Array.from(byExchange.values())
    .sort((a, b) => TRUST_RANK(b.trust) - TRUST_RANK(a.trust) || place(a) - place(b) || (b.volUsd ?? 0) - (a.volUsd ?? 0))
    .slice(0, max);
}
