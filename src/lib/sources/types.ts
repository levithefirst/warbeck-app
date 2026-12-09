import type { DataMode } from "../config";
import type { Coin, CoinLinks, JupInfo, Market, Pool, Receipt, ReserveRead, Rwa, Ticker, TokenInfo, TokenMeta } from "../types";

export interface SearchSpec {
  q: string;
  pages: number;
}

export interface Snapshot {
  id: string;
  /** naive WAT timestamp from the fixture, e.g. 2026-12-03T20:49:34 */
  capturedAtWat: string;
  label: string;
}

export interface DataSource {
  mode: DataMode;
  snapshot?: Snapshot;
  coins(): Promise<{ coins: Coin[]; receipt: Receipt }>;
  rwas(): Promise<{ rwas: Rwa[]; receipt: Receipt | null }>;
  markets(ids: string[]): Promise<{ markets: Record<string, Market>; receipts: Receipt[] }>;
  /**
   * Read search pages. `complete` is false when the deadline or an error cut the read short;
   * a spec that ran out of results early still counts as complete.
   */
  searchPools(
    specs: SearchSpec[],
    assetId: string,
    opts?: { deadline?: number; onPage?: (pools: Pool[]) => void },
  ): Promise<{ pools: Pool[]; receipts: Receipt[]; pagesRead: number; complete?: boolean }>;
  poolsByAddress(addrs: string[], assetId: string): Promise<{ pools: Pool[]; receipts: Receipt[] }>;
  /** If this address is a pool or pair, return it (so a DexScreener pair link resolves to its token). */
  resolvePool(address: string): Promise<{ pool: Pool; receipt: Receipt | null } | null>;
  /** Where a coin trades off chain (CoinGecko tickers), top markets by volume. Null when not read. */
  tickers?(coinId: string): Promise<{ tickers: Ticker[]; receipt: Receipt; receipts?: Receipt[] } | null>;
  /** A DexScreener pair id (any letter case) to its base token. */
  resolveDexPair?(id: string): Promise<{ mint: string; pairAddress: string; receipt: Receipt | null } | null>;
  /** CoinGecko coin id for an EVM contract address that the coin list does not hold. At most 4 calls. */
  coinByContract?(address: string): Promise<{ id: string; receipts: Receipt[] } | null>;
  tokenPools(mint: string): Promise<{ pools: Pool[]; receipts: Receipt[] }>;
  /** With a paid CoinGecko key only: CoinGecko's onchain token record for a mapped mint, as an extra receipt. */
  onchainToken?(mint: string): Promise<{ receipt: Receipt } | null>;
  tokenMeta(mint: string): Promise<{ meta: TokenMeta | null; receipt: Receipt | null }>;
  jupiter(mints: string[]): Promise<{ byMint: Record<string, JupInfo>; receipts: Receipt[] }>;
  /** GeckoTerminal token info (socials, holders) for at most `max` mints, one call each. */
  tokenInfo?(mints: string[], max: number): Promise<{ byMint: Record<string, TokenInfo>; receipts: Receipt[] }>;
  /** The mint account on chain: who can still mint more or freeze holders' tokens (null: revoked). */
  mintAccount?(mint: string): Promise<{ mintAuthority: string | null; freezeAuthority: string | null; receipt: Receipt } | null>;
  /** The real coin's links on CoinGecko (homepage, X, Telegram), cached a day. */
  coinLinks?(id: string): Promise<{ links: CoinLinks; receipt: Receipt } | null>;
  solUsd(): Promise<{ price: number | null; receipt: Receipt | null }>;
  reserves(pools: Pool[]): Promise<{ byPool: Record<string, ReserveRead>; receipt: Receipt | null }>;
  /** market-cap ranks to use when the live markets call does not answer (the bundled coin map) */
  fallbackRanks?(): Record<string, number>;
  /** replay only answers what it recorded */
  isRecordedAsset?(assetId: string): boolean;
  isRecordedMint?(mint: string): boolean;
  recordedQueries?(): string[];
}
