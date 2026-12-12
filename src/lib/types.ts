import type { DataMode } from "./config";

/** One fetched source. Every number on screen points at one of these. */
export interface Receipt {
  id: string;
  /** dictionary key for the label */
  label: string;
  url: string;
  fetchedAt: string; // ISO
  mode: DataMode;
  status?: number;
  /** dictionary key for an extra note, with vars */
  note?: string;
  noteVars?: Record<string, string | number>;
  /** read from the coin map bundled with the app, not from the live API */
  index?: boolean;
  /** fetched with the Analyst key on the pro host; the url is the same call on the public host */
  keyed?: boolean;
}

export interface Coin {
  id: string;
  symbol: string;
  name: string;
  platforms: Record<string, string>;
}

export interface Rwa {
  id: string;
  symbol: string;
  name: string;
  asset_type?: string;
}

export interface Market {
  id: string;
  rank: number | null;
  price: number | null;
  chg24: number | null;
  receiptId: string;
}

export interface Pool {
  address: string;
  name: string;
  dex: string;
  createdAt: string | null;
  baseMint: string;
  baseName: string;
  baseSymbol: string;
  baseCgId: string | null;
  quoteMint: string;
  quoteSymbol: string;
  liquidityUsd: number | null;
  /** set when GeckoTerminal's liquidity figure was an outlier on an unverified token and was not kept (see liquidity.ts) */
  liquidityOutlier?: boolean;
  vol24Usd: number | null;
  /** the base token's price in this pool, USD (GeckoTerminal base_token_price_usd) */
  priceUsd?: number | null;
  /** trades in the last 24 h (GeckoTerminal transactions.h24); unique traders when given */
  tx24?: { buys: number | null; sells: number | null; buyers: number | null; sellers: number | null; uniqueTraders: number | null } | null;
  receiptId: string;
  via: "search" | "address";
}

export type ReserveRead =
  | {
      status: "read";
      amount: number;
      quoteSymbol: string;
      quoteMint: string;
      vault: string | null;
      method: "vault" | "curve";
      receiptId: string;
    }
  | { status: "not_read"; why: "cap" | "time" | "error" | "layout" | "not_in_capture" | "quote_not_sol_or_usdc"; receiptId?: string };

export interface JupInfo {
  mint: string;
  name: string;
  symbol: string;
  isVerified: boolean | null;
  tags: string[];
  receiptId: string;
}

export interface TokenMeta {
  mint: string;
  name: string;
  symbol: string;
  cgId: string | null;
  receiptId: string;
}

/** One centralised-exchange market for a coin, from CoinGecko's tickers. */
export interface Ticker {
  exchange: string;
  pair: string;
  /** CoinGecko's trust score for the market (green, yellow, red) or null when it gives none */
  trust: string | null;
  volUsd: number | null;
  /** only when CoinGecko returns one */
  url: string | null;
  receiptId: string;
  /** the exchange's place in CoinGecko's own exchange ranking, when it is in the top 100 */
  exRank?: number | null;
  exRankReceiptId?: string;
}

/** GeckoTerminal's token info: the socials a token lists for itself, and its holder count (in beta). */
export interface TokenInfo {
  mint: string;
  holders: number | null;
  websites: string[];
  twitter: string | null;
  telegram: string | null;
  cgId: string | null;
  /** "set": someone can still mint more (or freeze holders' tokens); "revoked": no one can; absent: not given */
  mintAuthority?: "set" | "revoked" | null;
  freezeAuthority?: "set" | "revoked" | null;
  /** the share of the supply the 10 biggest holders own, in percent (GeckoTerminal holders.distribution_percentage.top_10) */
  top10Pct?: number | null;
  /** a launchpad token (pump.fun and the like): still on its launch curve, or moved to a full pool */
  launchpad?: { completed: boolean; progress: number | null } | null;
  receiptId: string;
}

/** The real coin's own links on CoinGecko. */
export interface CoinLinks {
  id: string;
  homepages: string[];
  twitter: string | null;
  telegram: string | null;
  chats: string[];
  receiptId: string;
}
