import { coingeckoBase, coingeckoHeaders, gtBase, gtHeaders, hasProKey, publicUrl, JUP_SEARCH, solanaRpcLabel, solanaRpcUrls } from "../config";
import { fetchJson } from "../http";
import { readQuoteSide, type GetMultiple } from "../reserves";
import type { Coin, CoinLinks, JupInfo, Market, Pool, Receipt, ReserveRead, Rwa, TokenInfo, TokenMeta } from "../types";
import { coinIndex, indexReceipt } from "./coin-index";
import { STALE_AFTER_MS, singleFlight } from "./single-flight";
import { parseGtPools } from "./geckoterminal";
import { parseExchangeRanks, parseTickers, type ExchangeRanks } from "./tickers";
import type { DataSource, SearchSpec } from "./types";

const HOUR = 3_600_000;
const FIVE_MIN = 300_000;
/** Jupiter answers by mint, shared by every read on the instance (see jupiter()). */
const jupMem = ((globalThis as unknown as { __wbJup?: Map<string, { at: number; info: JupInfo | null; receipt: Receipt }> }).__wbJup ??= new Map());
/** Jupiter calls in flight, by mint: a read waits for a page's prefetch instead of asking for the same mint again. */
const jupPending = ((globalThis as unknown as { __wbJupPending?: Map<string, Promise<void>> }).__wbJupPending ??= new Map());
/** For tests: forget the Jupiter answers. */
export function resetJupiter() {
  jupMem.clear();
  jupPending.clear();
}
const GT_INCLUDE = "include=base_token,quote_token,dex";
const DEXSCREENER_BASE = "https://api.dexscreener.com";
/** Chains tried for an EVM contract the coin list does not hold, most common first. */
export const EVM_PLATFORMS = ["ethereum", "base", "binance-smart-chain", "polygon-pos", "arbitrum-one", "optimistic-ethereum", "avalanche"];

function receipt(id: string, label: string, url: string, fetchedAt: string, extra: Partial<Receipt> = {}): Receipt {
  const pub = publicUrl(url);
  // GeckoTerminal reads are public with or without the key, so only a CoinGecko read is marked keyed
  const keyed = pub !== url && !pub.startsWith("https://api.geckoterminal.com/");
  return { id, label, url: pub, fetchedAt, mode: "live", ...(keyed ? { keyed: true } : {}), ...extra };
}

export function rpcGetMultiple(): GetMultiple {
  return async (keys, encoding) => {
    const ask = async (url: string, retries: number) => {
      const r = await fetchJson<{ result?: { value: unknown[] }; error?: { message: string } }>(url, {
        method: "POST",
        body: { jsonrpc: "2.0", id: 1, method: "getMultipleAccounts", params: [keys, { encoding }] },
        ttlMs: 120_000,
        retries,
      });
      if (r.data.error || !r.data.result) throw new Error(r.data.error?.message ?? "rpc error");
      return r.data.result.value;
    };
    const urls = solanaRpcUrls();
    // with two public RPCs the first answer wins and a throttled one cannot hold the page up
    return urls.length > 1 ? Promise.any(urls.map((u) => ask(u, 1))) : ask(urls[0], 4);
  };
}

/** Resolve with the promise, or null once the deadline passes. */
function raceDeadline<T>(p: Promise<T>, deadline: number | undefined): Promise<T | null> {
  if (deadline == null) return p;
  const left = deadline - Date.now();
  if (left <= 0) return Promise.resolve(null);
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([p.finally(() => clearTimeout(timer)), new Promise<null>((res) => (timer = setTimeout(() => res(null), left)))]);
}

/** How long a read waits for CoinGecko's coin and RWA lists before the last good copy or the bundled map answers. */
export const COINS_FAST_MS = STALE_AFTER_MS;

export class LiveSource implements DataSource {
  mode = "live" as const;

  fallbackRanks() {
    return coinIndex().ranks;
  }

  async coins() {
    const url = `${coingeckoBase()}/coins/list?include_platform=true`;
    // one load per instance at a time, mapped once: every cold read waits on the same request, at most
    // COINS_FAST_MS; past that the last good copy (its own date) or the bundled map (labelled as such) answers
    return singleFlight(
      `cg-coins ${url}`,
      async () => {
        const r = await fetchJson<Coin[]>(url, { ttlMs: HOUR, headers: coingeckoHeaders(), retries: 2 });
        const coins = r.data.map((c) => ({ id: c.id, symbol: c.symbol, name: c.name, platforms: c.platforms ?? {} }));
        return { coins, receipt: receipt("cg-coins", "src.cg_coins", url, r.fetchedAt, { note: "note.coins_count", noteVars: { n: coins.length } }) };
      },
      { ttlMs: HOUR, waitMs: COINS_FAST_MS, fallback: () => ({ coins: coinIndex().coins, receipt: indexReceipt("coins") }) },
    );
  }

  async rwas() {
    const url = `${coingeckoBase()}/rwas/list`;
    return singleFlight(
      `cg-rwas ${url}`,
      async () => {
        const r = await fetchJson<Rwa[]>(url, { ttlMs: HOUR, headers: coingeckoHeaders(), retries: 1 });
        return { rwas: r.data, receipt: receipt("cg-rwas", "src.cg_rwas", url, r.fetchedAt) };
      },
      { ttlMs: HOUR, waitMs: COINS_FAST_MS, fallback: () => ({ rwas: coinIndex().rwas, receipt: indexReceipt("rwas") }) },
    );
  }

  async markets(ids: string[]) {
    const uniq = Array.from(new Set(ids)).slice(0, 200);
    const markets: Record<string, Market> = {};
    const receipts: Receipt[] = [];
    if (!uniq.length) return { markets, receipts };
    for (let i = 0; i < uniq.length; i += 100) {
      const chunk = uniq.slice(i, i + 100);
      const url = `${coingeckoBase()}/coins/markets?vs_currency=usd&ids=${chunk.map(encodeURIComponent).join(",")}&per_page=250&page=1`;
      const id = `cg-markets-${i / 100 + 1}`;
      try {
        const r = await fetchJson<Array<{ id: string; market_cap_rank: number | null; current_price: number | null; price_change_percentage_24h: number | null }>>(url, {
          ttlMs: FIVE_MIN,
          headers: coingeckoHeaders(),
          retries: 2,
        });
        receipts.push(receipt(id, "src.cg_markets", url, r.fetchedAt));
        for (const m of r.data)
          markets[m.id] = { id: m.id, rank: m.market_cap_rank ?? null, price: m.current_price ?? null, chg24: m.price_change_percentage_24h ?? null, receiptId: id };
      } catch {
        /* prices stay unread; the card says so */
      }
    }
    return { markets, receipts };
  }

  async searchPools(specs: SearchSpec[], _assetId?: string, opts: { deadline?: number; onPage?: (pools: Pool[]) => void } = {}) {
    // Pages within one query are read in order (a short page ends it); at most 2 queries run at once.
    const results: Array<{ pools: Pool[]; receipts: Receipt[]; pages: number; complete: boolean }> = specs.map(() => ({ pools: [], receipts: [], pages: 0, complete: false }));
    const expired = () => opts.deadline != null && Date.now() >= opts.deadline;
    const runSpec = async (i: number) => {
      const s = specs[i];
      const out = results[i];
      for (let page = 1; page <= s.pages; page++) {
        if (expired()) return;
        const url = `${gtBase()}/search/pools?query=${encodeURIComponent(s.q)}&network=solana&page=${page}&${GT_INCLUDE}`;
        const id = `gt-search-${i + 1}-${page}`;
        try {
          const r = await raceDeadline(fetchJson<unknown>(url, { ttlMs: FIVE_MIN, headers: gtHeaders(), retries: 2 }), opts.deadline);
          if (!r) return;
          const got = parseGtPools(r.data, id, "search");
          out.receipts.push(receipt(id, "src.gt_search", url, r.fetchedAt, { note: "note.gt_page", noteVars: { q: s.q, page, rows: got.length } }));
          out.pools.push(...got);
          out.pages++;
          try {
            opts.onPage?.(got);
          } catch {
            /* a prefetch hook never breaks the search */
          }
          const rawCount = Array.isArray((r.data as { data?: unknown[] })?.data) ? (r.data as { data: unknown[] }).data.length : 0;
          if (rawCount < 20) break;
        } catch {
          return;
        }
      }
      out.complete = true;
    };
    let next = 0;
    const worker = async () => {
      while (next < specs.length) await runSpec(next++);
    };
    await Promise.all([worker(), worker()]);
    return {
      pools: results.flatMap((r) => r.pools),
      receipts: results.flatMap((r) => r.receipts),
      pagesRead: results.reduce((a, r) => a + r.pages, 0),
      complete: results.every((r) => r.complete),
    };
  }

  async poolsByAddress(addrs: string[]) {
    if (!addrs.length) return { pools: [], receipts: [] };
    const url = `${gtBase()}/networks/solana/pools/multi/${addrs.slice(0, 30).join(",")}?${GT_INCLUDE}`;
    try {
      const r = await fetchJson<unknown>(url, { ttlMs: FIVE_MIN, headers: gtHeaders(), retries: 3 });
      return { pools: parseGtPools(r.data, "gt-lookup", "address"), receipts: [receipt("gt-lookup", "src.gt_lookup", url, r.fetchedAt)] };
    } catch {
      return { pools: [], receipts: [] };
    }
  }

  async resolvePool(address: string) {
    const url = `${gtBase()}/networks/solana/pools/${address}?${GT_INCLUDE}`;
    try {
      const r = await fetchJson<unknown>(url, { ttlMs: FIVE_MIN, headers: gtHeaders(), retries: 2 });
      const pool = parseGtPools(r.data, "gt-pool", "address").find((p) => p.address === address);
      return pool ? { pool, receipt: receipt("gt-pool", "src.gt_lookup", url, r.fetchedAt) } : null;
    } catch {
      return null;
    }
  }

  /** CoinGecko's exchange ranking, top 100, one call cached for an hour; null when it does not answer. */
  private async exchangeRanks(): Promise<{ ex: ExchangeRanks; receipt: Receipt } | null> {
    const url = `${coingeckoBase()}/exchanges?per_page=100&page=1`;
    try {
      const r = await fetchJson<unknown>(url, { ttlMs: 60 * 60_000, headers: coingeckoHeaders(), retries: 1 });
      return { ex: parseExchangeRanks(r.data, "cg-exchanges"), receipt: receipt("cg-exchanges", "src.cg_exchanges", url, r.fetchedAt) };
    } catch {
      return null;
    }
  }

  async tickers(coinId: string) {
    const url = `${coingeckoBase()}/coins/${encodeURIComponent(coinId)}/tickers?include_exchange_logo=false&order=volume_desc`;
    try {
      const [r, ex] = await Promise.all([fetchJson<unknown>(url, { ttlMs: 15 * 60_000, headers: coingeckoHeaders(), retries: 1 }), this.exchangeRanks()]);
      return {
        tickers: parseTickers(r.data, "cg-tickers", 5, ex?.ex ?? null),
        receipt: receipt("cg-tickers", "src.cg_tickers", url, r.fetchedAt),
        receipts: ex ? [ex.receipt] : [],
      };
    } catch {
      return null;
    }
  }

  async resolveDexPair(id: string) {
    const url = `${DEXSCREENER_BASE}/latest/dex/pairs/solana/${encodeURIComponent(id)}`;
    try {
      const r = await fetchJson<{ pairs?: Array<{ chainId: string; pairAddress: string; baseToken: { address: string } }> | null }>(url, { ttlMs: FIVE_MIN, headers: gtHeaders(), retries: 1 });
      const pair = (r.data.pairs ?? []).find((p) => p.chainId === "solana" && p.pairAddress.toLowerCase() === id.toLowerCase());
      if (!pair) return null;
      return { mint: pair.baseToken.address, pairAddress: pair.pairAddress, receipt: receipt("dex-pair", "src.dex_pair", url, r.fetchedAt) };
    } catch {
      return null;
    }
  }

  async coinByContract(address: string) {
    const receipts: Receipt[] = [];
    for (const platform of EVM_PLATFORMS.slice(0, 4)) {
      const url = `${coingeckoBase()}/coins/${platform}/contract/${address.toLowerCase()}`;
      try {
        const r = await fetchJson<{ id?: string }>(url, { ttlMs: HOUR, headers: coingeckoHeaders(), retries: 0 });
        if (r.data.id) return { id: r.data.id, receipts: [...receipts, receipt(`cg-contract-${platform}`, "src.cg_contract", url, r.fetchedAt)] };
      } catch {
        /* not on this chain, or not answered: try the next */
      }
    }
    return null;
  }

  async tokenPools(mint: string) {
    const url = `${gtBase()}/networks/solana/tokens/${mint}/pools?page=1&${GT_INCLUDE}`;
    try {
      const r = await fetchJson<unknown>(url, { ttlMs: FIVE_MIN, headers: gtHeaders(), retries: 3 });
      return { pools: parseGtPools(r.data, "gt-token-pools", "address"), receipts: [receipt("gt-token-pools", "src.gt_token_pools", url, r.fetchedAt)] };
    } catch {
      return { pools: [], receipts: [] };
    }
  }

  async onchainToken(mint: string) {
    if (!hasProKey()) return null;
    const url = `${coingeckoBase()}/onchain/networks/solana/tokens/${mint}`;
    try {
      const r = await fetchJson<{ data?: { attributes?: { name?: string } } }>(url, { ttlMs: FIVE_MIN, headers: coingeckoHeaders(), retries: 1 });
      return { receipt: receipt("cg-onchain-token", "src.cg_onchain_token", url, r.fetchedAt, { note: "note.with_key" }) };
    } catch {
      return null;
    }
  }

  async tokenMeta(mint: string) {
    const url = `${gtBase()}/networks/solana/tokens/${mint}`;
    try {
      const r = await fetchJson<{ data: { attributes: { name: string; symbol: string; coingecko_coin_id: string | null } } }>(url, { ttlMs: FIVE_MIN, headers: gtHeaders(), retries: 3 });
      const a = r.data.data.attributes;
      return {
        meta: { mint, name: a.name ?? "", symbol: a.symbol ?? "", cgId: a.coingecko_coin_id ?? null, receiptId: "gt-token" },
        receipt: receipt("gt-token", "src.gt_token", url, r.fetchedAt),
      };
    } catch {
      return { meta: null, receipt: null };
    }
  }

  async tokenInfo(mints: string[], max: number) {
    const byMint: Record<string, TokenInfo> = {};
    const receipts: Receipt[] = [];
    const uniq = Array.from(new Set(mints)).slice(0, max);
    await Promise.all(
      uniq.map(async (mint, i) => {
        const url = `${gtBase()}/networks/solana/tokens/${mint}/info`;
        const id = `gt-info-${i + 1}`;
        try {
          const r = await fetchJson<{ data: { attributes: GtInfo } }>(url, { ttlMs: HOUR, headers: gtHeaders(), retries: 1 });
          byMint[mint] = tokenInfoOf(mint, r.data.data.attributes, id);
          receipts.push(receipt(id, "src.gt_info", url, r.fetchedAt, { note: "note.holders_beta" }));
        } catch {
          // no info: the lines and the reason that need it are left out, nothing else changes
        }
      }),
    );
    return { byMint, receipts };
  }

  async mintAccount(mint: string) {
    try {
      const [acc] = await rpcGetMultiple()([mint], "jsonParsed");
      const info = (acc as { data?: { parsed?: { type?: string; info?: { mintAuthority?: string | null; freezeAuthority?: string | null } } } } | null)?.data?.parsed;
      if (!info || info.type !== "mint" || !info.info) return null;
      return {
        mintAuthority: info.info.mintAuthority ?? null,
        freezeAuthority: info.info.freezeAuthority ?? null,
        receipt: receipt("rpc-mint", "src.rpc_mint", solanaRpcLabel(), new Date().toISOString(), { note: "note.rpc_method", noteVars: { method: "getMultipleAccounts", rpc: solanaRpcLabel() } }),
      };
    } catch {
      return null;
    }
  }

  async coinLinks(id: string) {
    const url = `${coingeckoBase()}/coins/${id}?localization=false&tickers=false&market_data=false&community_data=false&developer_data=false&sparkline=false`;
    try {
      const r = await fetchJson<{ links?: CgLinks }>(url, { ttlMs: 24 * HOUR, headers: coingeckoHeaders(), retries: 1 });
      return { links: coinLinksOf(id, r.data.links ?? {}, "cg-links"), receipt: receipt("cg-links", "src.cg_links", url, r.fetchedAt) };
    } catch {
      return null;
    }
  }

  async jupiter(mints: string[]) {
    // Each mint's answer is kept 5 min on this instance, with the receipt of the call that read it, so mints
    // already asked while the search was still paging (the prefetch) cost nothing here.
    const byMint: Record<string, JupInfo> = {};
    const receipts = new Map<string, Receipt>();
    const uniq = Array.from(new Set(mints));
    const now = Date.now();
    const todo = uniq.filter((m) => {
      const hit = jupMem.get(m);
      return !hit || now - hit.at > FIVE_MIN;
    });
    // a mint already being asked (a prefetch still in flight) is waited for, not asked again: a second call
    // for the same mints in another chunk is another URL, and Jupiter lite allows only a few calls a window
    const waits = new Set<Promise<void>>();
    const fresh: string[] = [];
    for (const m of todo) {
      const p = jupPending.get(m);
      if (p) waits.add(p);
      else fresh.push(m);
    }
    for (let i = 0; i < fresh.length; i += 40) {
      const chunk = fresh.slice(i, i + 40);
      const p = this.jupChunk(chunk).finally(() => {
        for (const m of chunk) if (jupPending.get(m) === p) jupPending.delete(m);
      });
      for (const m of chunk) jupPending.set(m, p);
      waits.add(p);
    }
    await Promise.all(waits);
    for (const m of uniq) {
      const hit = jupMem.get(m);
      if (!hit) continue;
      receipts.set(hit.receipt.id, hit.receipt);
      if (hit.info) byMint[m] = hit.info;
    }
    return { byMint, receipts: Array.from(receipts.values()) };
  }

  /** One Jupiter call for up to 40 mints; every answer, "not listed" included, is kept per mint. */
  private async jupChunk(chunk: string[]): Promise<void> {
    const url = `${JUP_SEARCH}?query=${chunk.join(",")}`;
    // named by the call's first mint: unique within a read, the same for the same call
    const id = `jup-${chunk[0].slice(0, 8)}`;
    try {
      const r = await fetchJson<Array<{ id: string; name: string; symbol: string; isVerified?: boolean; tags?: string[] }>>(url, {
        ttlMs: FIVE_MIN,
        retries: 3,
      });
      const rec = receipt(id, "src.jup", url, r.fetchedAt);
      const found = new Map<string, JupInfo>();
      for (const t of r.data) {
        if (!chunk.includes(t.id)) continue;
        // Only isVerified and tags are used. Other fields in this payload are ignored on purpose.
        found.set(t.id, { mint: t.id, name: t.name, symbol: t.symbol, isVerified: t.isVerified === true, tags: t.tags ?? [], receiptId: id });
      }
      if (jupMem.size > 20_000) jupMem.clear();
      // a mint Jupiter does not list is an answer too: remembered as "not listed", with this call's receipt
      for (const m of chunk) jupMem.set(m, { at: Date.now(), info: found.get(m) ?? null, receipt: rec });
    } catch {
      /* second witness missing for this chunk; not remembered, so the next read asks again */
    }
  }

  async solUsd() {
    const url = `${coingeckoBase()}/simple/price?ids=solana&vs_currencies=usd`;
    try {
      const r = await fetchJson<{ solana?: { usd?: number } }>(url, { ttlMs: FIVE_MIN, headers: coingeckoHeaders(), retries: 2 });
      return { price: r.data.solana?.usd ?? null, receipt: receipt("cg-sol", "src.cg_sol", url, r.fetchedAt) };
    } catch {
      return { price: null, receipt: null };
    }
  }

  async reserves(pools: Pool[]) {
    const byPool: Record<string, ReserveRead> = {};
    if (!pools.length) return { byPool, receipt: null };
    const res = await readQuoteSide(
      pools.map((p) => ({ address: p.address, quoteMint: p.quoteMint, baseMint: p.baseMint })),
      rpcGetMultiple(),
    );
    const at = new Date().toISOString();
    for (const p of pools) {
      const r = res.get(p.address);
      if (!r) continue;
      byPool[p.address] =
        r.status === "read"
          ? { status: "read", amount: r.amount, quoteSymbol: p.quoteSymbol, quoteMint: p.quoteMint, vault: r.vault, method: r.method, receiptId: "rpc" }
          : { status: "not_read", why: r.why };
    }
    return {
      byPool,
      receipt: receipt("rpc", "src.rpc", solanaRpcLabel(), at, { note: "note.rpc", noteVars: { n: pools.length } }),
    };
  }
}

export interface GtInfo {
  websites?: string[] | null;
  twitter_handle?: string | null;
  telegram_handle?: string | null;
  coingecko_coin_id?: string | null;
  holders?: { count?: number | null; distribution_percentage?: { top_10?: string | number | null } | null } | null;
  mint_authority?: string | null;
  freeze_authority?: string | null;
  launchpad_details?: { completed?: boolean | null; graduation_percentage?: number | null } | null;
}

/** "99.7075" to 99.7; anything that is not a share from 0 to 100 is not given. */
export function top10Of(v: string | number | null | undefined): number | null {
  const n = typeof v === "number" ? v : v != null && v !== "" ? Number(v) : NaN;
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

/** GeckoTerminal says "yes" or "no" for an authority; anything else is not given. */
function authority(v: string | null | undefined): "set" | "revoked" | null {
  return v === "yes" ? "set" : v === "no" ? "revoked" : null;
}

export interface CgLinks {
  homepage?: string[] | null;
  twitter_screen_name?: string | null;
  telegram_channel_identifier?: string | null;
  chat_url?: string[] | null;
}

/** The socials, the holder count, the two authorities and the launchpad state. Nothing else in this payload is used. */
export function tokenInfoOf(mint: string, a: GtInfo, receiptId: string): TokenInfo {
  const lp = a.launchpad_details;
  return {
    mint,
    mintAuthority: authority(a.mint_authority),
    freezeAuthority: authority(a.freeze_authority),
    launchpad: lp ? { completed: !!lp.completed, progress: typeof lp.graduation_percentage === "number" ? lp.graduation_percentage : null } : null,
    holders: typeof a.holders?.count === "number" ? a.holders.count : null,
    top10Pct: top10Of(a.holders?.distribution_percentage?.top_10),
    websites: (a.websites ?? []).filter(Boolean),
    twitter: a.twitter_handle || null,
    telegram: a.telegram_handle || null,
    cgId: a.coingecko_coin_id ?? null,
    receiptId,
  };
}

export function coinLinksOf(id: string, l: CgLinks, receiptId: string): CoinLinks {
  return {
    id,
    homepages: (l.homepage ?? []).filter(Boolean),
    twitter: l.twitter_screen_name || null,
    telegram: l.telegram_channel_identifier || null,
    chats: (l.chat_url ?? []).filter(Boolean),
    receiptId,
  };
}
