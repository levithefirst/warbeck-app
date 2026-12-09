import type { Pool } from "../types";

interface GtResource {
  id: string;
  type: string;
  attributes: Record<string, unknown>;
  relationships?: Record<string, { data?: { id: string; type: string } | null }>;
}

interface GtResponse {
  data: GtResource | GtResource[];
  included?: GtResource[];
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/**
 * Parse a GeckoTerminal pools response. Requires include=base_token,quote_token,dex:
 * since 5 Dec 2026 the token name, symbol and mint only come in `included`.
 */
export function parseGtPools(json: unknown, receiptId: string, via: Pool["via"]): Pool[] {
  const r = json as GtResponse;
  const list = Array.isArray(r?.data) ? r.data : r?.data ? [r.data] : [];
  const inc = new Map<string, GtResource>();
  for (const i of r?.included ?? []) inc.set(i.id, i);
  const out: Pool[] = [];
  for (const p of list) {
    if (p.type !== "pool") continue;
    const a = p.attributes;
    const baseId = p.relationships?.base_token?.data?.id;
    const quoteId = p.relationships?.quote_token?.data?.id;
    const dexId = p.relationships?.dex?.data?.id;
    const base = baseId ? inc.get(baseId) : undefined;
    const quote = quoteId ? inc.get(quoteId) : undefined;
    if (!base || !quote) continue; // cannot name the token without include=; skip rather than guess
    const vol = a.volume_usd as Record<string, unknown> | undefined;
    out.push({
      address: String(a.address),
      name: String(a.name ?? ""),
      dex: dexId ?? "",
      createdAt: (a.pool_created_at as string) ?? null,
      baseMint: String(base.attributes.address),
      baseName: String(base.attributes.name ?? ""),
      baseSymbol: String(base.attributes.symbol ?? ""),
      baseCgId: (base.attributes.coingecko_coin_id as string) ?? null,
      quoteMint: String(quote.attributes.address),
      quoteSymbol: String(quote.attributes.symbol ?? ""),
      liquidityUsd: num(a.reserve_in_usd),
      vol24Usd: num(vol?.h24),
      priceUsd: num(a.base_token_price_usd),
      tx24: tx24Of((a.transactions as Record<string, unknown> | undefined)?.h24),
      receiptId,
      via,
    });
  }
  return out;
}

/** GeckoTerminal transactions.h24: buys, sells, buyers, sellers and (when given) unique traders. */
export function tx24Of(h: unknown): Pool["tx24"] {
  if (!h || typeof h !== "object") return null;
  const o = h as Record<string, unknown>;
  const v = { buys: num(o.buys), sells: num(o.sells), buyers: num(o.buyers), sellers: num(o.sellers), uniqueTraders: num(o.unique_traders) };
  return Object.values(v).some((x) => x != null) ? v : null;
}
