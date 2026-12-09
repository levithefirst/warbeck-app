import type { DataSource, SearchSpec } from "@/lib/sources/types";
import type { Coin, CoinLinks, JupInfo, Market, Pool, Receipt, ReserveRead, Rwa, TokenInfo } from "@/lib/types";

/** A tiny in-memory DataSource for building scenarios the captures do not hold. */
export interface FakeData {
  coins: Coin[];
  rwas?: Rwa[];
  markets?: Record<string, Partial<Market>>;
  pools?: Array<Partial<Pool> & { address: string; baseMint: string }>;
  jup?: Record<string, Partial<JupInfo>>;
  reserves?: Record<string, number>;
  solUsd?: number;
  /** what the onchain token read says about a mint (GeckoTerminal keyless, CoinGecko onchain with a key) */
  meta?: Record<string, { name: string; symbol: string }>;
  /** Jupiter does not answer */
  jupDown?: boolean;
  /** GeckoTerminal token info by mint */
  info?: Record<string, Partial<TokenInfo>>;
  /** the real coin's CoinGecko links by coin id */
  links?: Record<string, Partial<CoinLinks>>;
}

const at = "2026-12-06T10:00:00.000Z";
const rec = (id: string, label: string, url: string): Receipt => ({ id, label, url, fetchedAt: at, mode: "live" });

export function pool(p: Partial<Pool> & { address: string; baseMint: string }): Pool {
  return {
    name: `${p.baseSymbol ?? "X"} / SOL`,
    dex: "pumpswap",
    createdAt: "2026-06-01T00:00:00Z",
    baseName: "X",
    baseSymbol: "X",
    baseCgId: null,
    quoteMint: "So11111111111111111111111111111111111111112",
    quoteSymbol: "SOL",
    liquidityUsd: 1000,
    vol24Usd: 100,
    receiptId: "gt-search-1",
    via: "search",
    ...p,
  };
}

export class FakeSource implements DataSource {
  mode = "live" as const;
  calls: Record<string, number> = {};
  constructor(private d: FakeData) {}
  private hit(k: string) {
    this.calls[k] = (this.calls[k] ?? 0) + 1;
  }
  async coins() {
    this.hit("coins");
    return { coins: this.d.coins, receipt: rec("cg-coins", "src.cg_coins", "https://api.coingecko.com/api/v3/coins/list?include_platform=true") };
  }
  async rwas() {
    this.hit("rwas");
    return { rwas: this.d.rwas ?? [], receipt: rec("cg-rwas", "src.cg_rwas", "https://api.coingecko.com/api/v3/rwas/list") };
  }
  /** the bundled coin map's ranks, here the ranks the test gives */
  fallbackRanks() {
    return Object.fromEntries(Object.entries(this.d.markets ?? {}).flatMap(([id, m]) => (m.rank != null ? [[id, m.rank]] : [])));
  }
  async markets(ids: string[]) {
    this.hit("markets");
    const markets: Record<string, Market> = {};
    for (const id of ids) {
      const m = this.d.markets?.[id];
      if (m) markets[id] = { id, rank: m.rank ?? null, price: m.price ?? null, chg24: m.chg24 ?? null, receiptId: "cg-markets-1" };
    }
    return { markets, receipts: [rec("cg-markets-1", "src.cg_markets", "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd")] };
  }
  async searchPools(_specs: SearchSpec[]) {
    this.hit("search");
    return { pools: (this.d.pools ?? []).map(pool), receipts: [rec("gt-search-1", "src.gt_search", "https://api.geckoterminal.com/api/v2/search/pools?query=x")], pagesRead: 3, complete: true };
  }
  async poolsByAddress() {
    this.hit("poolsByAddress");
    return { pools: [], receipts: [] };
  }
  async resolvePool() {
    this.hit("resolvePool");
    return null;
  }
  async tokenPools(mint: string) {
    this.hit("tokenPools");
    const pools = (this.d.pools ?? []).filter((p) => p.baseMint === mint).map((p) => ({ ...pool(p), receiptId: "gt-token-pools", via: "address" as const }));
    return { pools, receipts: [rec("gt-token-pools", "src.gt_token_pools", `https://api.geckoterminal.com/api/v2/networks/solana/tokens/${mint}/pools`)] };
  }
  async tokenMeta(mint: string) {
    this.hit("tokenMeta");
    const m = this.d.meta?.[mint];
    if (!m) return { meta: null, receipt: null };
    return { meta: { mint, name: m.name, symbol: m.symbol, cgId: null, receiptId: "gt-token" }, receipt: rec("gt-token", "src.gt_token", `https://api.geckoterminal.com/api/v2/networks/solana/tokens/${mint}`) };
  }
  async jupiter(mints: string[]) {
    this.hit("jupiter");
    if (this.d.jupDown) return { byMint: {}, receipts: [] };
    const byMint: Record<string, JupInfo> = {};
    for (const m of mints) {
      const j = this.d.jup?.[m];
      byMint[m] = { mint: m, name: j?.name ?? "", symbol: j?.symbol ?? "", isVerified: j?.isVerified ?? false, tags: j?.tags ?? [], receiptId: "jup-1" };
    }
    return { byMint, receipts: [rec("jup-1", "src.jup", "https://lite-api.jup.ag/tokens/v2/search?query=x")] };
  }
  async tokenInfo(mints: string[], max: number) {
    this.hit("tokenInfo");
    const byMint: Record<string, TokenInfo> = {};
    const receipts: Receipt[] = [];
    Array.from(new Set(mints))
      .slice(0, max)
      .forEach((mint, i) => {
        this.hit("tokenInfoCall");
        const a = this.d.info?.[mint];
        if (!a) return;
        const id = `gt-info-${i + 1}`;
        byMint[mint] = { mint, holders: null, websites: [], twitter: null, telegram: null, cgId: null, ...a, receiptId: id };
        receipts.push(rec(id, "src.gt_info", `https://api.geckoterminal.com/api/v2/networks/solana/tokens/${mint}/info`));
      });
    return { byMint, receipts };
  }
  async coinLinks(id: string) {
    this.hit("coinLinks");
    const l = this.d.links?.[id];
    if (!l) return null;
    return {
      links: { id, homepages: [], twitter: null, telegram: null, chats: [], ...l, receiptId: "cg-links" },
      receipt: rec("cg-links", "src.cg_links", `https://api.coingecko.com/api/v3/coins/${id}`),
    };
  }
  async solUsd() {
    this.hit("solUsd");
    return { price: this.d.solUsd ?? 100, receipt: rec("cg-sol", "src.cg_sol", "https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd") };
  }
  async reserves(pools: Pool[]) {
    this.hit("reserves");
    const byPool: Record<string, ReserveRead> = {};
    for (const p of pools) {
      const a = this.d.reserves?.[p.address];
      byPool[p.address] = a != null ? { status: "read", amount: a, quoteSymbol: "SOL", quoteMint: p.quoteMint, vault: null, method: "vault", receiptId: "rpc" } : { status: "not_read", why: "cap" };
    }
    return { byPool, receipt: rec("rpc", "src.rpc", "https://api.mainnet-beta.solana.com") };
  }
}
