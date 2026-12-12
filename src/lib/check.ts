/**
 * The verdict engine. Same code path for live and replay; only the DataSource differs.
 */
import { t } from "@/i18n";
import { issuerMint } from "./issuers";
import { hasProKey, pagesPerQuery, type DataMode } from "./config";
import { dexLabel } from "./format";
import { borrowedFrom, crowdOf, priceGapOf, volumeHoldersOf, type Truth } from "./truth";
import { HttpError } from "./http";
import { mintAccountState } from "./mint-facts";
import { parseInput, type ParsedInput, type PastedFrom } from "./input";
import {
  assetGuessesFromToken,
  pastedGuesses,
  chainsOf,
  classify,
  familyAllChains,
  familyOnSolana,
  exactMatches,
  indexBySolanaMint,
  isVersionName,
  parseVersion,
  resolveAsset,
  WSOL_MINT,
  looseMatches,
  compoundNames,
  coinNames,
  rwaVersions,
  type Asset,
  type Candidate,
  type FamilyMember,
  type Reason,
  type Verdict,
} from "./match";
import { containsWords, norm } from "./normalize";
import { skeleton } from "./lookalike";
import { CHAIN_NAMES } from "./chains";
import { shownVsMeasured, USDC, WSOL } from "./reserves";
import { LiveSource } from "./sources/live";
import { DEFAULT_SNAPSHOT, ReplaySource, type SnapshotId } from "./sources/replay";
import type { DataSource, SearchSpec, Snapshot } from "./sources/types";
import type { Coin, JupInfo, Market, Pool, Receipt, ReserveRead, Rwa, Ticker, TokenInfo } from "./types";

/** Cap on pools whose quote side we read per query (highest 24h volume first). */
export const RESERVE_CAP = 12;
export { PAGES_PER_QUERY } from "./limits";
import { PAGES_PER_QUERY } from "./limits";
import { capPool } from "./liquidity";

/**
 * Pools recorded in the labelled captures that have since dropped off the volume-ranked search.
 * Looked up by address so the "oldest" and acceptance pools stay visible live. Source:
 * fixtures/raw/round3/qrl-capture-2026-12-03.json and fixtures/raw/qrl-capture-2026-12-05.json.
 */
export const KNOWN_POOLS: Record<string, string[]> = {
  "quantum-resistant-ledger": [
    "2MZfT69MQ3Nujwhu6Rc5oa8WwdajxJfPihx97LawL4Cv", // 8ehhvGzb pump.fun curve, first pool 7 Mar 2026
    "DPKWjcR4dL4XsUCk3oseHEnMcU9xpqiYzFniGHkG3R6E", // 939jtYn2 pumpswap
    "2uXsNqPc6UcHg6V5q6EuDwKqWr49H31NX2ASxxwEhE1N", // FgukSm3i pumpswap
  ],
};

export interface AssetCard {
  asset: Asset;
  market: Market | null;
  chains: string[];
  cgUrl: string | null;
}

export interface PoolRow extends Pool {
  reserve: ReserveRead;
  quoteUsd: number | null;
  agreement: "ok" | "disagree" | "unknown";
}

export interface TokenRow {
  mint: string;
  name: string;
  symbol: string;
  verdict: Verdict | null;
  bucket: string;
  reasons: Reason[];
  pools: PoolRow[];
  firstPool: PoolRow | null;
  vol24: number;
  jup: JupInfo | null;
  coinId: string | null;
  issuer: string | null;
  market: Market | null;
  /** GeckoTerminal token info for a copy: top 10 holders' share and the two authorities (read for the busiest copies) */
  security?: { top10Pct: number | null; mintAuthority: "set" | "revoked" | null; freezeAuthority: "set" | "revoked" | null; src: string } | null;
}

/** What was pasted, for "You pasted a Birdeye link for ...". */
export interface Pasted {
  from: PastedFrom;
  /** the Solana mint it led to, or the EVM contract */
  mint?: string;
  evm?: string;
}

interface Base {
  query: string;
  mode: DataMode;
  snapshot?: Snapshot;
  fallback?: "rate_limit" | "error";
  receipts: Receipt[];
  pasted?: Pasted;
}

export interface Suggestion {
  id: string;
  kind: "coin" | "rwa";
  name: string;
  symbol: string;
}

export interface CheckOk extends Base {
  kind: "asset" | "mint";
  asset: AssetCard;
  otherCandidates: { id: string; name: string; symbol: string; kind: string; rank: number | null; better?: boolean; assetType?: string }[];
  headline: { verdict: Verdict | null; key: string; vars: Record<string, string | number> };
  /** on a pasted-mint page: the asset's own answer, shown second (headline then says what the pasted mint is) */
  assetHeadline?: { verdict: Verdict | null; key: string; vars: Record<string, string | number> };
  /** which case the headline is: own Solana mint, wrapped versions, none, SOL itself, or a stock */
  case: "own_mint" | "wrapped" | "none" | "sol" | "stock";
  /** the rule that picked the asset from the exact matches */
  rule: "only" | "stock_ticker" | "lowest_rank" | "tie";
  hero: Reason[];
  real: TokenRow[];
  copies: TokenRow[];
  unsure: TokenRow[];
  otherCoins: TokenRow[];
  sameSymbol: TokenRow[];
  /** tokens whose name mentions the asset but whose name and ticker are something else: never Copy, never counted */
  mentions: TokenRow[];
  focus: TokenRow | null;
  oldest: { row: TokenRow; pool: PoolRow } | null;
  /** R3-M1: price gap, buyers vs sellers, volume vs holders for the copy the page leads with */
  truth?: Truth | null;
  /** the copy with the most shown liquidity; beatsReal is set on pages where a real mint exists */
  biggest: { row: TokenRow; pool: PoolRow; beatsReal: boolean } | null;
  /** search-based reasons, shown next to the copy count */
  body: Reason[];
  /** where the real coin trades off chain (CoinGecko tickers); null when not read */
  trades: { tickers: Ticker[] } | null;
  counts: {
    copyTokens: number;
    copyPools: number;
    pages: number;
    /** search pages the method asks for; fewer read means a partial count */
    target: number;
    complete: boolean;
    poolsSeen: number;
    readCap: number;
    /** pools whose balance read was cut by the time budget */
    balancesPending: number;
    /** search pages asked per query (3 keyless, more with a paid key) */
    perQuery: number;
    /** how many names were searched */
    searches?: number;
    /** the search gave nothing and was asked once more */
    searchRetried?: boolean;
  };
  /** copies whose first pool opened in the day before the read, with a per-day count for the week before it */
  fresh: Fresh;
  /** when the search was read (ISO); shown with the count */
  readAt: string;
  /** set when a later read was partial and this complete one is shown instead */
  lastFull?: boolean;
  solUsd: number | null;
}

/**
 * A pasted mint that copies no famous name: its own facts instead of an empty answer. Every field is read,
 * none guessed; a fact that was not read is null and the page leaves its line out.
 */
export interface TokenFacts {
  mint: string;
  name: string;
  symbol: string;
  /** where it launched: the dex of its first pool ("pump.fun", "PumpSwap", ...) */
  launchpad: string | null;
  /** a pump.fun-style token still on its launch curve (true), or moved to a full pool (false) */
  onCurve: boolean | null;
  firstPool: { at: string; dex: string; address: string } | null;
  /** its busiest pool, with what it really holds on the side that pays sellers */
  pool: PoolRow | null;
  holders: number | null;
  mintAuthority: "set" | "revoked" | null;
  freezeAuthority: "set" | "revoked" | null;
  /** receipt ids for the lines above */
  src: { pools: string | null; info: string | null; authority: string | null };
}

export type CheckResult =
  | CheckOk
  | (Base & { kind: "nomatch"; tokenName?: string; mint?: string; evm?: string; suggest?: Suggestion[]; tx?: boolean; token?: TokenFacts; notSolana?: boolean; unknownMint?: "missing" | "not_mint" })
  | (Base & { kind: "unrecorded"; recorded: string[] })
  | (Base & { kind: "unavailable"; reason: "rate_limit" | "error" | "slow"; mint?: string; retried?: boolean });

export interface CheckOpts {
  mode: DataMode;
  snapshot?: SnapshotId;
}

class Ctx {
  receipts = new Map<string, Receipt>();
  add(r: Receipt | null | undefined | Receipt[]) {
    for (const x of Array.isArray(r) ? r : r ? [r] : []) if (!this.receipts.has(x.id)) this.receipts.set(x.id, x);
  }
  list() {
    return Array.from(this.receipts.values());
  }
}

function cgUrl(a: Asset): string | null {
  return a.kind === "coin" ? `https://www.coingecko.com/en/coins/${a.id}` : null;
}

function toAsset(c: Candidate | Coin, kind: "coin" | "rwa" = "coin"): Asset {
  const cand = c as Candidate;
  return { kind: cand.kind ?? kind, id: c.id, name: c.name, symbol: c.symbol, platforms: c.platforms ?? {}, assetType: cand.assetType };
}

/** Live: the longest the price read that ranks several exact matches may take. */
export const RANK_READ_MS = 4_000;
/** A pasted token's ticker counts as a famous name only for coins ranked this high on CoinGecko (top 1,000, as for suggestions). */
export const FAMOUS_SYMBOL_RANK = 1000;
/** When the bundled coin map already ranks one candidate among the famous ones, the live rank read gets only this long. */
export const FAST_RANK_MS = 900;
/** A bundled rank at or above this counts as famous for the fast path. */
export const FAST_RANK_TOP = 300;
/** live: how long the verdict header waits for the price read before it paints without the rank line */
export const HEADER_MARKETS_MS = 1_000;
/** a pool search that gave nothing is asked once more only if this much budget is left */
export const SEARCH_RETRY_MIN_MS = 1_500;
/**
 * The Jupiter witness is asked while the search is still paging (each page's mints, as it lands), so after the
 * search only the last mints are left. It always gets at least this long after the search, even when the search
 * ran to the deadline: the search keeps its whole budget (round 5: a 1.5 s reserve cut SOL and USDT a page short).
 */
export const JUP_FLOOR_MS = 1_000;
/** mints per Jupiter call, and the most one read asks about */
export const JUP_CHUNK = 40;
const JUP_MAX_MINTS = 120;

async function chooseAsset(src: DataSource, text: string, coins: Coin[], rwas: Rwa[], ctx: Ctx, opts: { exactOnly?: boolean } = {}) {
  const exact = exactMatches(text, coins, rwas);
  const loose = opts.exactOnly ? [] : looseMatches(text, coins, rwas);
  const compound = opts.exactOnly ? [] : compoundNames(text, coins);
  if (!exact.length && !loose.length) return null;
  let ranks: Record<string, number | null> = {};
  if (exact.length + loose.length + compound.length > 1) {
    const ids = new Set<string>();
    for (const c of [...exact, ...loose]) {
      if (c.kind === "coin") ids.add(c.id);
      else for (const v of rwaVersions(c, coins).slice(0, 20)) ids.add(v.id);
    }
    for (const c of compound) ids.add(c.id);
    // every candidate gets a rank: ids the bundled map ranks go first, so a 200-id cap never drops the famous one
    const fb = src.fallbackRanks?.() ?? {};
    const ordered = Array.from(ids).sort((a, b) => (fb[a] ?? 1e9) - (fb[b] ?? 1e9));
    // live: ranking the matches may wait at most RANK_READ_MS; past that the bundled map's ranks pick.
    // When the bundled map already puts a candidate among the famous ones (Solana, Apple, USD Coin), the pick
    // will not change, so a cold page waits only FAST_RANK_MS for the live ranks (final brief items 6 and 18).
    const famous = ordered.length > 0 && (fb[ordered[0]] ?? Infinity) <= FAST_RANK_TOP;
    const by = src.mode === "live" ? Date.now() + (famous ? FAST_RANK_MS : RANK_READ_MS) : undefined;
    const { markets, receipts } = await within(src.markets(ordered.slice(0, 200)), by, { markets: {}, receipts: [] });
    ctx.add(receipts);
    ranks = Object.fromEntries(Object.entries(markets).map(([id, m]) => [id, m.rank]));
    // an id the price read did not cover is ranked from the bundled coin map, so the pick rule still works
    for (const id of ids) if (ranks[id] == null && fb[id] != null) ranks[id] = fb[id];
  }
  const res = resolveAsset(text, coins, rwas, ranks, opts);
  if (!res) return null;
  const others = res.alternatives.slice(0, 4).map((c) => ({ id: c.id, name: c.name, symbol: c.symbol, kind: c.kind, rank: c.rank, ...(c.assetType ? { assetType: c.assetType } : {}) }));
  return {
    asset: res.asset,
    rule: res.rule,
    others: res.better ? [{ id: res.better.id, name: res.better.name, symbol: res.better.symbol, kind: res.better.kind, rank: res.better.rank, better: true }, ...others.filter((o) => o.id !== res.better!.id)].slice(0, 4) : others,
  };
}

/** Which wording a tokenized RWA gets, from CoinGecko's asset_type (pre-IPO is read from a "(Pre-IPO)" record). */
export function stockWord(assetType: string | undefined): "stock" | "preipo" | "etf" | "commodity" {
  const a = (assetType ?? "").toLowerCase();
  if (a === "pre-ipo" || a === "private") return "preipo";
  if (a === "etf" || a === "fund") return "etf";
  if (a === "commodity") return "commodity";
  return "stock";
}

/** Human chain names for CoinGecko platform ids. */
export function chainName(id: string): string {
  return CHAIN_NAMES[id] ?? id.split("-").map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
}

function quoteUsd(r: ReserveRead, solUsd: number | null): number | null {
  if (r.status !== "read") return null;
  if (r.quoteMint === USDC) return r.amount;
  if (r.quoteMint === WSOL && solUsd != null) return r.amount * solUsd;
  return null;
}

export const OTHER_COINS_MAX = 5;

function emptyRow(mint: string, name: string, symbol: string): TokenRow {
  return { mint, name, symbol, verdict: null, bucket: "unrelated", reasons: [], pools: [], firstPool: null, vol24: 0, jup: null, coinId: null, issuer: null, market: null };
}

/** Which headline case an asset is, from CoinGecko's map alone. */
export function caseOf(asset: Asset, family: FamilyMember[]): CheckOk["case"] {
  if (asset.kind === "rwa") return "stock";
  if (asset.id === "solana") return "sol";
  if (family.some((f) => f.self)) return "own_mint";
  return family.length ? "wrapped" : "none";
}

/** What a pasted mint is, as one sentence: the verdict for that mint, not for the asset it names. */
export function mintHeadline(verdict: Verdict | null, member: FamilyMember | undefined, asset: Asset, family: FamilyMember[], reasons: Reason[] = []): CheckOk["headline"] {
  const name = asset.name;
  const kase = caseOf(asset, family);
  if (verdict === "real") {
    // a stock or pre-IPO record is never "the real" thing on Solana: only a tokenized product of it
    if (asset.kind === "rwa") return { verdict: "real", key: "headline.mint_product", vars: { name, coin: member?.coin.name ?? name } };
    if (member?.mint === WSOL_MINT || (kase === "sol" && (!member || member.self))) return { verdict: "real", key: "headline.mint_wsol", vars: { name } };
    if (!member || member.self) return { verdict: "real", key: "headline.mint_real", vars: { name } };
    return { verdict: "real", key: kase === "stock" ? "headline.mint_product" : "headline.mint_version", vars: { name, coin: member.coin.name } };
  }
  if (verdict === "copy") {
    const realMint = family.find((f) => f.self)?.mint;
    if ((kase === "own_mint" || kase === "sol") && realMint) return { verdict: "copy", key: "headline.mint_copy_real", vars: { name, mint: realMint } };
    if (kase === "wrapped") return { verdict: "copy", key: "headline.mint_copy_wrapped", vars: { name, n: family.length } };
    if (kase === "stock" && family.length) return { verdict: "copy", key: "headline.mint_copy_stock", vars: { name, n: family.length } };
    return { verdict: "copy", key: "headline.mint_copy_none", vars: { name, symbol: asset.symbol.toUpperCase() } };
  }
  return { verdict: "unsure", key: "headline.mint_unsure", vars: { name, signs: signsOf(reasons, name) } };
}

/** The conflicting signs behind a Not sure, named in one line: what Jupiter says, what CoinGecko says, who issued it. */
export function signsOf(reasons: Reason[], name: string): string {
  const has = (k: string) => reasons.find((r) => r.key === k);
  const out: string[] = [];
  if (has("reason.jup_verified")) out.push(t("signs.jup_verified"));
  else if (has("reason.witness_down")) out.push(t("signs.jup_down"));
  out.push(t("signs.cg_not_mapped", { name }));
  const iss = has("reason.issued_by") ?? has("reason.issuer_known");
  if (iss?.vars) out.push(t("signs.issuer_listed", { issuer: String(iss.vars.issuer), n: Number(iss.vars.n) }));
  else if (has("reason.issuer_suffix") || has("reason.issued_by_only")) {
    const r = (has("reason.issuer_suffix") ?? has("reason.issued_by_only"))!;
    out.push(t("signs.issuer_mint", { issuer: String(r.vars?.issuer ?? "") }));
  }
  return out.join(" ");
}

/** The part of a verdict that needs only CoinGecko: it can render before pools are read. */
export type HeaderView = Pick<CheckOk, "kind" | "query" | "mode" | "snapshot" | "asset" | "otherCandidates" | "headline" | "assetHeadline" | "case" | "rule" | "hero" | "receipts" | "fallback">;

/** Callbacks and limits for one run: header first, then pools, then balances. */
export interface Stage {
  onHeader?(h: HeaderView): void;
  onPools?(p: { pages: number; target: number; pools: number }): void;
  /** a pasted mint's own verdict, before the asset's read starts */
  onMint?(h: MintHead): void;
  /** epoch ms after which slow reads are cut short and the result says "partial" */
  deadline?: number;
}

/** Resolve with the promise, or with `fallback` once the deadline passes. */
function within<T>(p: Promise<T>, deadline: number | undefined, fallback: T): Promise<T> {
  if (!deadline) return p;
  const left = deadline - Date.now();
  if (left <= 0) return Promise.resolve(fallback);
  return Promise.race([p, new Promise<T>((res) => setTimeout(() => res(fallback), left))]);
}

async function assetPage(
  src: DataSource,
  ctx: Ctx,
  query: string,
  asset: Asset,
  others: CheckOk["otherCandidates"],
  rule: CheckOk["rule"],
  coins: Coin[],
  coinsReceipt: string,
  focusMint: string | null,
  stage: Stage = {},
): Promise<CheckOk> {
  // WARBECK_DEBUG_STAGES=1: one line per stage with the time since the read began, to see which stage misses
  const t0 = Date.now();
  const mark = process.env.WARBECK_DEBUG_STAGES === "1" ? (what: string) => console.log(`[stage] ${asset.id} ${what} +${Date.now() - t0} ms`) : () => {};
  const coinByMint = indexBySolanaMint(coins);
  const family = familyOnSolana(asset, coins);
  const familyMints = new Set(family.map((f) => f.mint));

  // Pools: search, started now so it runs while CoinGecko answers
  const specs: SearchSpec[] = [];
  const addSpec = (q: string, pages: number) => {
    if (q && !specs.some((s) => norm(s.q) === norm(q))) specs.push({ q, pages });
  };
  const perQuery = src.mode === "live" ? pagesPerQuery() : PAGES_PER_QUERY;
  if (!/^cg:/i.test(query)) addSpec(query, perQuery);
  addSpec(asset.name, perQuery);
  addSpec(asset.symbol.toUpperCase(), perQuery);
  if (asset.kind === "rwa") for (const f of family.slice(0, 3)) addSpec(f.coin.symbol.toUpperCase(), 1);
  const target = specs.reduce((a, x) => a + x.pages, 0);
  const searchBy = stage.deadline;
  // prefetch the witness while the search pages: the answers are kept per mint, so the call after the search is
  // mostly hits. Only full calls of 40 mints go early; Jupiter lite turns away a burst of small calls (one per page
  // made big names lose the witness to 429s), so the reads make as many calls as one call after the search would.
  const seen = new Set<string>();
  let buf: string[] = [];
  const prefetch = (pools: Pool[]) => {
    for (const p of pools) {
      if (seen.size >= JUP_MAX_MINTS || seen.has(p.baseMint)) continue;
      seen.add(p.baseMint);
      buf.push(p.baseMint);
    }
    while (buf.length >= JUP_CHUNK) {
      src.jupiter(buf.slice(0, JUP_CHUNK)).catch(() => {});
      buf = buf.slice(JUP_CHUNK);
    }
  };
  const searchP = src.searchPools(specs, asset.id, { deadline: searchBy, onPage: src.mode === "live" ? prefetch : undefined });
  const tickersP = asset.kind === "coin" && src.tickers ? within(src.tickers(asset.id).catch(() => null), stage.deadline, null) : Promise.resolve(null);
  // with a paid key only: CoinGecko's onchain record of the mapped mint, as one extra receipt
  const mapped = family.find((f) => f.self)?.mint ?? family[0]?.mint;
  const onchainP = mapped && src.onchainToken ? within(src.onchainToken(mapped).catch(() => null), stage.deadline, null) : Promise.resolve(null);

  // Market data for the asset and its Solana versions
  const marketIds = [asset.kind === "coin" ? asset.id : null, ...family.map((f) => f.coin.id)].filter(Boolean) as string[];
  // bounded by the read budget: a throttled price read must not hold the page past it
  const NO_MARKETS = { markets: {} as Record<string, Market>, receipts: [] as Receipt[], cut: true };
  type MRes = Awaited<ReturnType<DataSource["markets"]>> & { cut?: boolean };
  const marketsP = within(src.markets(marketIds), stage.deadline, NO_MARKETS) as Promise<MRes>;
  // the header needs only CoinGecko's map: live, it waits at most HEADER_MARKETS_MS for prices, then paints
  // without the rank line, and the full answer adds it when the price read is in
  // (every live read, with or without a header to paint: slow prices never hold the search and the witness)
  const early: MRes | null = src.mode === "live" ? await within<MRes | null>(marketsP, Date.now() + HEADER_MARKETS_MS, null) : await marketsP;
  if (early) ctx.add(early.receipts);

  // Where it lives
  let chains = chainsOf(asset.platforms);
  if (asset.kind === "rwa") chains = Array.from(new Set(familyAllChains(asset, coins).flatMap((c) => chainsOf(c.platforms))));

  // Headline and CoinGecko-only reasons
  const own = family.find((f) => f.self);
  const kase = caseOf(asset, family);
  const sym = asset.symbol.toUpperCase();
  const headline: CheckOk["headline"] =
    kase === "none"
      ? { verdict: "copy", key: "headline.not_on_solana", vars: { symbol: sym, name: asset.name } }
      : kase === "sol"
        ? { verdict: "real", key: "headline.sol", vars: { mint: own!.mint } }
        : kase === "own_mint"
          ? { verdict: "real", key: "headline.own_mint", vars: { name: asset.name, mint: own!.mint } }
          : kase === "wrapped"
            ? { verdict: null, key: family.length === 1 ? "headline.wrapped_one" : "headline.wrapped", vars: { name: asset.name, symbol: sym, n: family.length } }
            : family.length === 0
              ? asset.assetType === "private"
                ? { verdict: "copy", key: "headline.private_none", vars: { name: asset.name, symbol: sym } }
                : { verdict: "copy", key: "headline.stock_none", vars: { name: asset.name, symbol: sym } }
              : stockWord(asset.assetType) === "commodity"
                ? commodityHeadline(asset.name, family.filter((f) => f.role === "backed").length, family.filter((f) => f.role !== "backed").length)
                : { verdict: "real", key: `headline.${stockWord(asset.assetType)}${family.length === 1 ? "_one" : ""}`, vars: { name: asset.name, n: family.length } };
  const heroFor = (markets: Record<string, Market>) => {
    const hero: Reason[] = [];
    const am = asset.kind === "coin" ? markets[asset.id] : undefined;
    if (asset.assetType === "private") {
      // a famous private name CoinGecko does not list at all: say so plainly, as for a pre-IPO company
      hero.push({ key: "hero.private", vars: { asset: asset.name }, src: coinsReceipt });
    } else if (kase === "none" || (kase === "stock" && !family.length)) {
      hero.push({ key: "reason.asset_not_on_solana", vars: { asset: asset.name }, src: coinsReceipt });
      if (am?.rank != null)
        hero.push(
          chains.length
            ? { key: "hero.lives_rank", vars: { asset: asset.name, rank: am.rank, chains: chains.map(chainName).join(", ") }, src: am.receiptId }
            : { key: "hero.lives_rank_native", vars: { asset: asset.name, rank: am.rank }, src: am.receiptId },
        );
    } else if (kase === "wrapped") {
      hero.push({ key: "hero.native_not_on_solana", vars: { asset: asset.name }, src: coinsReceipt });
      hero.push({ key: "hero.wrapped_listed", vars: { n: family.length, issuers: family.map((f) => f.issuer || f.coin.name).join(", ") }, src: coinsReceipt });
      hero.push({ key: "hero.wrapped_not_native", vars: { asset: asset.name }, src: coinsReceipt });
    } else if (kase === "sol") hero.push({ key: "hero.sol_native", src: coinsReceipt });
    else if (kase === "own_mint") hero.push({ key: "hero.own_mint", vars: { asset: asset.name, id: asset.id }, src: coinsReceipt });
    else {
      const kind = stockWord(asset.assetType);
      hero.push({ key: `hero.mapped_means_${kind}`, vars: { asset: asset.name, lname: asset.name.toLowerCase() }, src: coinsReceipt });
      if (kind === "commodity") {
        const backed = family.filter((f) => f.role === "backed");
        const funds = family.filter((f) => f.role !== "backed");
        if (backed.length) hero.push({ key: "hero.commodity_backed", vars: { lname: asset.name.toLowerCase(), list: backed.map((f) => `${f.coin.name} ${f.coin.symbol.toUpperCase()}`).join(", ") }, src: coinsReceipt });
        if (funds.length) hero.push({ key: "hero.commodity_funds", vars: { lname: asset.name.toLowerCase(), list: funds.map((f) => `${f.coin.name} ${f.coin.symbol.toUpperCase()}`).join(", ") }, src: coinsReceipt });
      } else hero.push({ key: "hero.mapped_issuers", vars: { issuers: family.map((f) => `${f.issuer || f.coin.name} ${f.coin.symbol.toUpperCase()}`).join(", ") }, src: coinsReceipt });
    }
    const assetCard: AssetCard = { asset, market: asset.kind === "coin" ? markets[asset.id] ?? null : null, chains, cgUrl: cgUrl(asset) };
    return { hero, assetCard };
  };
  let { hero, assetCard } = heroFor(early?.markets ?? {});
  const otherCandidates = others.filter((o) => !family.some((f) => f.coin.id === o.id));
  // a pasted mint leads with what that mint is, which is only known at the end: no early header for it
  mark(`header${early ? "" : " (prices later)"}`);
  if (!focusMint) stage.onHeader?.({
    kind: focusMint ? "mint" : "asset",
    query,
    mode: src.mode,
    snapshot: src.snapshot,
    asset: assetCard,
    otherCandidates,
    headline,
    case: kase,
    rule,
    hero,
    receipts: ctx.list(),
  });


  let search = await searchP;
  // the search gave nothing at all: ask once more if there is time, and say so
  let searchRetried = false;
  if (search.pagesRead === 0 && src.mode === "live" && (!searchBy || searchBy - Date.now() > SEARCH_RETRY_MIN_MS)) {
    searchRetried = true;
    search = await src.searchPools(specs, asset.id, { deadline: searchBy, onPage: src.mode === "live" ? prefetch : undefined });
  }
  ctx.add(search.receipts);
  mark(`search pages=${search.pagesRead} complete=${search.complete !== false}`);
  const byAddr = new Map<string, Pool>();
  for (const p of search.pools) if (!byAddr.has(p.address)) byAddr.set(p.address, p);
  const known = (KNOWN_POOLS[asset.id] ?? []).filter((a) => !byAddr.has(a));
  const [look, tp] = await Promise.all([
    known.length ? within(src.poolsByAddress(known, asset.id), stage.deadline, { pools: [], receipts: [] }) : Promise.resolve({ pools: [] as Pool[], receipts: [] as Receipt[] }),
    focusMint && !familyMints.has(focusMint) ? within(src.tokenPools(focusMint), stage.deadline, { pools: [], receipts: [] }) : Promise.resolve({ pools: [] as Pool[], receipts: [] as Receipt[] }),
  ]);
  ctx.add(look.receipts);
  ctx.add(tp.receipts);
  for (const p of [...look.pools, ...tp.pools]) if (!byAddr.has(p.address)) byAddr.set(p.address, p);
  const pools = Array.from(byAddr.values());
  stage.onPools?.({ pages: search.pagesRead, target, pools: pools.length });

  // Group by token
  const tokens = new Map<string, { name: string; symbol: string; pools: Pool[] }>();
  for (const p of pools) {
    const t = tokens.get(p.baseMint) ?? { name: p.baseName, symbol: p.baseSymbol, pools: [] };
    t.pools.push(p);
    tokens.set(p.baseMint, t);
  }
  for (const f of family) if (!tokens.has(f.mint)) tokens.set(f.mint, { name: f.coin.name, symbol: f.coin.symbol.toUpperCase(), pools: [] });

  // Jupiter second witness: family mints plus anything name- or symbol-related
  const related = Array.from(tokens.keys()).slice(0, JUP_MAX_MINTS);
  const noJup = { byMint: {}, receipts: [] as Receipt[] };
  const jupBy = stage.deadline ? Math.max(stage.deadline, Date.now() + JUP_FLOOR_MS) : undefined;
  let jup: { byMint: Record<string, JupInfo>; receipts: Receipt[] } = await within(src.jupiter(related), jupBy, noJup);
  // one more try when Jupiter did not answer; a read without it is kept 60 s only
  if (related.length && !jup.receipts.length) jup = await within(src.jupiter(related), jupBy, noJup);
  const jupMissing = related.length > 0 && jup.receipts.length === 0;
  ctx.add(jup.receipts);
  mark(`jupiter mints=${related.length}${jupMissing ? " (missing)" : ""}`);

  // prices are detail: waited for only after the search and the witness, so slow prices never starve them
  const mres = early ?? (await marketsP);
  const { markets } = mres;
  const marketsCut = mres.cut === true && marketIds.length > 0;
  mark(`markets${marketsCut ? " (cut)" : ""}`);
  if (!early) {
    ctx.add(mres.receipts);
    ({ hero, assetCard } = heroFor(markets));
  }
  const rows: TokenRow[] = [];
  for (const [mint, t] of tokens) {
    const c = classify(
      { mint, name: t.name, symbol: t.symbol },
      { asset, family, coinByMint, coins, jup: jup.byMint[mint] ?? null, jupDown: jupMissing, src: { coins: coinsReceipt } },
    );
    const member: FamilyMember | undefined = c.bucket === "real" ? c.member : undefined;
    rows.push({
      ...emptyRow(mint, t.name, t.symbol),
      verdict: c.verdict,
      bucket: c.bucket,
      reasons: c.reasons,
      jup: jup.byMint[mint] ?? null,
      coinId: member?.coin.id ?? (c.bucket === "other_coin" ? c.coin.id : null),
      issuer: member ? member.issuer || null : null,
      market: member ? markets[member.coin.id] ?? null : null,
      pools: t.pools.map((p) => ({ ...p, reserve: { status: "not_read", why: "cap" }, quoteUsd: null, agreement: "unknown" })),
      vol24: t.pools.reduce((a, p) => a + (p.vol24Usd ?? 0), 0),
    });
  }

  // Quote-side reserves for copy pools (and the pasted token), highest volume first, capped
  const copyRows = rows.filter((r) => r.bucket === "copy" || r.mint === focusMint);

  // R3-M1 and R3-M2: token info (holders, listed links) for the lead copy and the busiest copies, read
  // next to the balances. At most 5 calls keyless, 12 with the key; the real coin's links once.
  const busiestCopyPool = rows
    .filter((r) => r.bucket === "copy")
    .flatMap((r) => r.pools)
    .sort((a, b) => (b.vol24Usd ?? 0) - (a.vol24Usd ?? 0))[0];
  const focusRow = focusMint ? rows.find((r) => r.mint === focusMint) : undefined;
  const leadMint = focusRow?.bucket === "copy" ? focusRow.mint : busiestCopyPool?.baseMint ?? null;
  const infoCap = src.mode === "live" && hasProKey() ? 12 : 5;
  const infoMints = [leadMint, ...rows.filter((r) => r.bucket === "copy").sort((a, b) => b.vol24 - a.vol24).map((r) => r.mint)].filter((m): m is string => !!m);
  const infoP =
    infoMints.length && src.tokenInfo
      ? within(src.tokenInfo(Array.from(new Set(infoMints)), infoCap), stage.deadline, { byMint: {}, receipts: [] as Receipt[] })
      : Promise.resolve({ byMint: {} as Record<string, TokenInfo>, receipts: [] as Receipt[] });
  const linksP = infoMints.length && asset.kind === "coin" && src.coinLinks ? within(src.coinLinks(asset.id), stage.deadline, null) : Promise.resolve(null);
  // a chart liquidity figure that is absurd on an unverified token is dropped before anything is ranked or printed
  for (const r of rows) for (const p of r.pools) capPool(p, r.verdict);
  const allCopyPools = copyRows.flatMap((r) => r.pools);
  const toRead = [...allCopyPools].sort((a, b) => (b.vol24Usd ?? 0) - (a.vol24Usd ?? 0)).slice(0, RESERVE_CAP);
  for (const p of allCopyPools) if (p.via === "address" && !toRead.includes(p)) toRead.push(p);
  // the deepest-looking copy pool is always measured, for the "biggest one" line
  const deepest = [...allCopyPools].sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0))[0];
  if (deepest && !toRead.includes(deepest)) toRead.push(deepest);
  const [{ price: solUsd, receipt: solR }, reserves] = await Promise.all([
    within(src.solUsd(), stage.deadline, { price: null, receipt: null }),
    within(src.reserves(toRead), stage.deadline, { byPool: {}, receipt: null, timedOut: true } as Awaited<ReturnType<DataSource["reserves"]>> & { timedOut?: boolean }),
  ]);
  const balancesCut = (reserves as { timedOut?: boolean }).timedOut === true && toRead.length > 0;
  mark(`balances pools=${toRead.length}${balancesCut ? " (cut)" : ""}`);
  ctx.add(solR);
  ctx.add(reserves.receipt);
  for (const r of rows) {
    for (const p of r.pools) {
      const rr = reserves.byPool[p.address];
      if (rr) {
        p.reserve = rr;
        p.quoteUsd = quoteUsd(rr, solUsd);
        p.agreement = shownVsMeasured(p.liquidityUsd, p.quoteUsd);
      } else if (balancesCut && toRead.includes(p)) p.reserve = { status: "not_read", why: "time" };
    }
    r.pools.sort((a, b) => (b.vol24Usd ?? 0) - (a.vol24Usd ?? 0));
    const dated = r.pools.filter((p) => p.createdAt).sort((a, b) => a.createdAt!.localeCompare(b.createdAt!));
    r.firstPool = dated[0] ?? null;
  }

  // Borrowed identity: a copy that lists the real coin's own website, X or Telegram says so, with both receipts
  const [info, links] = await Promise.all([infoP, linksP]);
  ctx.add(info.receipts);
  if (links) ctx.add(links.receipt);
  // the security line on each copy card: top 10 holders' share and the two authorities, as GeckoTerminal reads them
  for (const r of rows) {
    const ti = info.byMint[r.mint];
    if (r.bucket === "copy" && ti && (ti.top10Pct != null || ti.mintAuthority || ti.freezeAuthority))
      r.security = { top10Pct: ti.top10Pct ?? null, mintAuthority: ti.mintAuthority ?? null, freezeAuthority: ti.freezeAuthority ?? null, src: ti.receiptId };
  }
  for (const r of rows) {
    const ti = info.byMint[r.mint];
    if (r.bucket !== "copy" || !ti || !links) continue;
    const items = borrowedFrom(ti, links.links);
    if (items.length)
      r.reasons = [
        r.reasons[0],
        { key: items.length === 1 ? "reason.borrowed_one" : "reason.borrowed", vars: { items: items.join(", "), asset: asset.name }, src: ti.receiptId, src2: links.receipt.id },
        ...r.reasons.slice(1),
      ];
  }

  const byVol = (a: TokenRow, b: TokenRow) => b.vol24 - a.vol24;
  const real = rows.filter((r) => r.bucket === "real").sort(byVol);
  const copies = rows.filter((r) => r.bucket === "copy").sort(byVol);
  const unsure = rows.filter((r) => r.bucket === "unsure").sort(byVol);
  // Other CoinGecko coins: only the ones that carry this exact name or ticker, or a listed version of it ("Wrapped X"). At most 5.
  const names = [query, asset.name, asset.symbol].map(norm).filter(Boolean);
  const otherCoins = rows
    .filter((r) => r.bucket === "other_coin")
    .filter((r) => names.includes(norm(r.name)) || names.includes(norm(r.symbol)) || containsWords(r.name, asset.name))
    .sort(byVol)
    .slice(0, OTHER_COINS_MAX);
  const sameSymbol = rows.filter((r) => r.bucket === "same_symbol").sort(byVol);
  const mentions = rows.filter((r) => r.bucket === "mentions").sort(byVol);

  // "Oldest" and "biggest" claims, only where they are true.
  const realPools = real.flatMap((r) => r.pools);
  const hasRealOnSolana = family.length > 0 && (asset.kind === "rwa" || family.some((f) => f.self));
  let oldest: CheckOk["oldest"] = null;
  for (const r of copies)
    if (r.firstPool && (!oldest || r.firstPool.createdAt! < oldest.pool.createdAt!)) oldest = { row: r, pool: r.firstPool };
  if (oldest && hasRealOnSolana) {
    // On a page with a real mint, the line stands only if the copy's pool predates every real pool we saw.
    const realDates = realPools.map((p) => p.createdAt).filter(Boolean) as string[];
    if (!realDates.length || realDates.some((d) => d <= oldest!.pool.createdAt!)) oldest = null;
  }
  let biggest: CheckOk["biggest"] = null;
  for (const r of copies)
    for (const p of r.pools) {
      if (p.liquidityUsd == null || p.liquidityUsd <= 0) continue;
      const b = biggest?.pool;
      if (!b || p.liquidityUsd > b.liquidityUsd! || (p.liquidityUsd === b.liquidityUsd && (p.vol24Usd ?? 0) > (b.vol24Usd ?? 0)))
        biggest = { row: r, pool: p, beatsReal: false };
    }
  if (biggest && hasRealOnSolana) {
    const realMax = Math.max(0, ...realPools.map((p) => p.liquidityUsd ?? 0));
    if (realPools.length && biggest.pool.liquidityUsd! > realMax) biggest.beatsReal = true;
    else biggest = null;
  }

  // Search-based reasons, shown with the count
  const searchSrc = search.receipts[0]?.id ?? coinsReceipt;
  const jupSrc = jup.receipts[0]?.id;
  const body: Reason[] = [];
  if (search.pagesRead > 0) {
    if (kase === "none") {
      if (copies.length) body.push({ key: "hero.none_mapped", vars: { n: copies.length }, src: searchSrc });
      if (jupSrc && copies.length && copies.every((c) => c.jup && c.jup.isVerified === false)) body.push({ key: "hero.jup_none", src: jupSrc });
    } else if (!copies.length) body.push({ key: "line.no_copies", src: searchSrc });
  }
  if (unsure.length && jupSrc) body.push({ key: unsure.length === 1 ? "hero.unsure_one" : "hero.unsure", vars: { n: unsure.length }, src: unsure[0].jup?.receiptId ?? jupSrc });

  let focus: TokenRow | null = null;
  if (focusMint) {
    focus = rows.find((r) => r.mint === focusMint) ?? null;
    if (focus && (focus.bucket === "same_symbol" || focus.bucket === "unrelated")) {
      focus = {
        ...focus,
        verdict: "unsure",
        reasons: [...focus.reasons, { key: "reason.mint_not_in_cg", src: coinsReceipt }].slice(0, 4),
      };
    }
  }

  // the lead copy's truth lines: its busiest pool's price and trades, and its holders
  let truth: Truth | null = null;
  const leadRow = leadMint ? rows.find((r) => r.mint === leadMint) : undefined;
  if (leadRow) {
    const lp = leadRow.pools[0];
    truth = {
      mint: leadRow.mint,
      name: leadRow.name,
      priceGap: priceGapOf(assetCard.market, lp),
      crowd: crowdOf(lp, info.byMint[leadRow.mint]?.holders),
      volumeHolders: volumeHoldersOf(lp, info.byMint[leadRow.mint]),
    };
  }

  // Complete means identity and counts are final: the pool search answered in full (the counts) and Jupiter
  // answered (the second witness behind Not sure). Balances, prices and token info are detail: a row whose
  // balance was not read says so on that row, and never makes the count look unfinished.
  const complete = search.complete !== false && !jupMissing;
  mark(`done complete=${complete}${balancesCut ? " balances-pending" : ""}${marketsCut ? " prices-pending" : ""}`);
  const readAt = search.receipts.map((r) => r.fetchedAt).sort().at(-1) ?? new Date().toISOString();
  const tk = await tickersP;
  const onchain = await onchainP;
  if (onchain) ctx.add(onchain.receipt);
  if (tk) ctx.add([tk.receipt, ...(tk.receipts ?? [])]);
  return {
    kind: focusMint ? "mint" : "asset",
    query,
    mode: src.mode,
    snapshot: src.snapshot,
    receipts: [],
    asset: assetCard,
    otherCandidates,
    headline,
    case: kase,
    rule,
    hero,
    body,
    real,
    copies,
    unsure,
    otherCoins,
    sameSymbol,
    mentions,
    focus,
    oldest,
    biggest,
    truth,
    trades: tk ? { tickers: tk.tickers } : null,
    // the search's own read time; the "new" line is measured from it
    counts: {
      copyTokens: copies.length,
      copyPools: copies.reduce((a, r) => a + r.pools.length, 0),
      pages: search.pagesRead,
      searchRetried,
      target,
      complete,
      poolsSeen: pools.length,
      readCap: RESERVE_CAP,
      balancesPending: balancesCut ? toRead.length : 0,
      perQuery,
      searches: specs.length,
    },
    readAt,
    fresh: freshCopies(copies, readAt),
    solUsd,
  };
}

export interface Fresh {
  /** copies first traded in the 24 hours before the read */
  k: number;
  n: number;
  /** copies first traded on each of the 7 days before the read, oldest first */
  days: number[];
}

/** From pool creation times already fetched: how many copies are new. Measured from the read time, not from now. */
export function freshCopies(copies: TokenRow[], readAt: string): Fresh {
  const at = Date.parse(readAt);
  const DAY = 86_400_000;
  const days = Array.from({ length: 7 }, () => 0);
  let k = 0;
  for (const row of copies) {
    const t = Date.parse(row.firstPool?.createdAt ?? "");
    if (!Number.isFinite(t) || t > at) continue;
    const ago = Math.floor((at - t) / DAY);
    if (ago === 0) k++;
    if (ago < 7) days[6 - ago]++;
  }
  return { k, n: copies.length, days };
}

/** Run one check against any DataSource (live, replay, or a test stand-in). */
/** Where a query points: one cache key per resolved asset, so $QRL, qrl and QRL share one read. */
export type Target =
  | { key: string; run: string; rule?: CheckOk["rule"]; others?: CheckOk["otherCandidates"] }
  | { key: null; final: CheckResult };

export async function resolveTarget(src: DataSource, rawQuery: string): Promise<Target> {
  const ctx = new Ctx();
  const input = parseInput(rawQuery);
  if (input.kind === "address") return { key: `addr:${input.address}`, run: rawQuery };
  if (input.kind === "dexpair") return { key: `dexpair:${input.id.toLowerCase()}`, run: rawQuery };
  if (input.kind === "evm") return { key: `evm:${input.address.toLowerCase()}`, run: rawQuery };
  if (input.tx) return { key: null, final: { kind: "nomatch", tx: true, query: rawQuery, mode: src.mode, snapshot: src.snapshot, receipts: [] } };
  if (input.link) return { key: null, final: { kind: "nomatch", pasted: { from: input.link }, query: rawQuery, mode: src.mode, snapshot: src.snapshot, receipts: [] } };
  if (notSolanaAddress(input.text)) return { key: null, final: { kind: "nomatch", notSolana: true, query: rawQuery, mode: src.mode, snapshot: src.snapshot, receipts: [] } };
  // the two lists load together: on a cold instance each may wait its full STALE_AFTER_MS, never one after the other
  const [{ coins, receipt: coinsR }, { rwas, receipt: rwaR }] = await Promise.all([src.coins(), src.rwas()]);
  ctx.add(coinsR);
  ctx.add(rwaR);
  const chosen = await chooseAsset(src, input.text, coins, rwas, ctx);
  const base = { query: rawQuery, mode: src.mode, snapshot: src.snapshot, receipts: ctx.list() };
  if (!chosen) return { key: null, final: { kind: "nomatch", suggest: suggest(input.text, coins, rwas, src), ...base } };
  if (src.isRecordedAsset && !src.isRecordedAsset(chosen.asset.id))
    return { key: null, final: { kind: "unrecorded", recorded: src.recordedQueries?.() ?? [], ...base } };
  return { key: `asset:${chosen.asset.kind}:${chosen.asset.id}`, run: `cg:${chosen.asset.kind}:${chosen.asset.id}`, rule: chosen.rule, others: chosen.others };
}

/** Text that looks like an address from another chain (0x…), not a full EVM contract: no name to look up. */
export function notSolanaAddress(text: string): boolean {
  return /^0x[0-9a-f]+$/i.test(text.trim());
}

/** Edit distance, stopping early once it passes `max`. */
function within2(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, cur[j]);
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/**
 * "Did you mean": names and tickers one or two letters away (one for short words), and longer names that
 * start with the query, among the top 1,000 coins by market cap and the RWAs, best ranked first.
 * Unranked coins are left out, so a typo never suggests a coin nobody has heard of.
 */
export function suggest(text: string, coins: Coin[], rwas: Rwa[], src?: Pick<DataSource, "fallbackRanks">): Suggestion[] {
  const q = norm(text.replace(/[-_]+/g, " ")).replace(QUERY_TAIL, "");
  if (q.length < 3) return [];
  const first = q.split(" ")[0];
  const max = q.length <= 5 ? 1 : 2;
  const ranks = src?.fallbackRanks?.() ?? {};
  const qSkel = skeleton(text);
  const hits: Array<Suggestion & { d: number; r: number }> = [];
  const seen = new Set<string>();
  const consider = (id: string, kind: "coin" | "rwa", name: string, symbol: string, r: number) => {
    const names = kind === "rwa" ? [norm(name.replace(/\(pre-ipo\)/i, ""))] : coinNames(name).map(norm);
    const core = names[0];
    const dn = Math.min(...names.map((n) => within2(q, n, max)));
    const sym = norm(symbol);
    const ds = sym.length >= 4 ? within2(q, sym, 1) : Infinity;
    // a longer name that starts with the query as its first word: "pudgy" for Pudgy Penguins
    const starts = names.some((n) => n.split(" ").length >= 2 && n.split(" ")[0] === q) ? 1 : Infinity;
    // the other way round: "tesla-motors" or "tesla motors" for Tesla
    const head = first !== q && first.length >= 4 && names.includes(first) ? 1 : Infinity;
    // the same name once swapped digits and letter pairs are read as letters ("S0lana"): one step away, whatever the length
    const look = qSkel.length >= 3 && (names.some((n) => skeleton(n) === qSkel) || skeleton(symbol) === qSkel) ? 1 : Infinity;
    const d = Math.min(dn <= max ? dn : Infinity, ds <= 1 ? ds : Infinity, starts, head, look);
    if (d === 0 || d === Infinity) return;
    const k = `${kind}:${core}`;
    if (seen.has(k)) return;
    seen.add(k);
    hits.push({ id, kind, name: kind === "coin" ? coinNames(name)[0] : name, symbol, d, r });
  };
  // a stock ranks by its best-ranked listed version; one with none sits after the top 1,000 coins
  const versionRank = new Map<string, number>();
  for (const c of coins) {
    const r = ranks[c.id];
    if (r == null) continue;
    const m = c.name.match(/^(.+?)\s*(?:\(|x?stock\b|tokenized)/i);
    if (m) {
      const k = norm(m[1]);
      if (!versionRank.has(k) || versionRank.get(k)! > r) versionRank.set(k, r);
    }
  }
  for (const r of rwas) consider(r.id, "rwa", r.name, r.symbol, versionRank.get(norm(r.name.replace(/\(pre-ipo\)/i, ""))) ?? 1500);
  for (const c of coins) if (ranks[c.id] != null) consider(c.id, "coin", c.name, c.symbol, ranks[c.id]);
  return hits
    .sort((a, b) => a.d - b.d || a.r - b.r || a.name.length - b.name.length)
    .slice(0, 3)
    .map(({ id, kind, name, symbol }) => ({ id, kind, name, symbol }));
}

const QUERY_TAIL = /\s+(inc|incorporated|corp|corporation|co|ltd|plc|company|coin|token|stock|shares?)$/;

/** An EVM contract: the coin list first (no extra call), then CoinGecko's contract lookup. */
async function coinForContract(src: DataSource, ctx: Ctx, address: string, coins: Coin[]): Promise<Coin | null> {
  const a = address.toLowerCase();
  const inList = coins.find((c) => Object.entries(c.platforms ?? {}).some(([k, v]) => k !== "solana" && v.toLowerCase() === a));
  if (inList) return inList;
  const hit = await src.coinByContract?.(address);
  if (!hit) return null;
  ctx.add(hit.receipts);
  return coins.find((c) => c.id === hit.id) ?? null;
}

/**
 * What the pasted mint is, read before anything else: the coin list (already loaded), one token read,
 * one pools read for that mint, and Jupiter. No pool search. The asset's own answer comes after it.
 */
export interface MintHead {
  query: string;
  mode: DataMode;
  snapshot?: Snapshot;
  mint: string;
  pasted: Pasted;
  asset: Asset;
  others: CheckOk["otherCandidates"];
  rule: CheckOk["rule"];
  case: CheckOk["case"];
  focus: TokenRow;
  headline: CheckOk["headline"];
  receipts: Receipt[];
  /** Jupiter did not answer: the verdict stands on CoinGecko alone and is not kept for long */
  witnessDown: boolean;
}

export type MintStart = { head: MintHead } | { final: CheckResult };

/** Live: the longest any one read may hold up a pasted mint's first verdict. */
export const PASTE_READ_MS = 4_500;
const NO_META = { meta: null, receipt: null } as Awaited<ReturnType<DataSource["tokenMeta"]>>;
const NO_POOLS = { pools: [] as Pool[], receipts: [] as Receipt[] };

export async function mintHead(src: DataSource, rawQuery: string): Promise<MintStart> {
  const ctx = new Ctx();
  const input0 = parseInput(rawQuery);
  if (input0.kind !== "address" && input0.kind !== "dexpair") throw new Error("mintHead takes a Solana address or pair");
  const from = input0.from;
  // the two lists load together: on a cold instance each may wait its full STALE_AFTER_MS, never one after the other
  const [{ coins, receipt: coinsR }, { rwas, receipt: rwaR }] = await Promise.all([src.coins(), src.rwas()]);
  ctx.add(coinsR);
  ctx.add(rwaR);
  const coinByMint = indexBySolanaMint(coins);
  const base = (mint?: string) => ({ query: rawQuery, mode: src.mode, snapshot: src.snapshot, receipts: ctx.list(), pasted: { from, mint } as Pasted });

  let pastedAddr: string;
  if (input0.kind === "dexpair") {
    const pr = await src.resolveDexPair?.(input0.id);
    if (!pr) return { final: { kind: "nomatch", ...base() } };
    ctx.add(pr.receipt);
    pastedAddr = pr.mint;
  } else pastedAddr = input0.address;

  // a mapped mint needs no token read: CoinGecko already names it; an unmapped one needs no other call to get a verdict
  // live: each read gets PASTE_READ_MS, so a throttled source cannot hold the first verdict up
  const reads = (m: string) => {
    const by = src.mode === "live" ? Date.now() + PASTE_READ_MS : undefined;
    return Promise.all([
      coinByMint.has(m) ? Promise.resolve(NO_META) : within(src.tokenMeta(m), by, NO_META),
      coinByMint.has(m) ? Promise.resolve(NO_POOLS) : within(src.tokenPools(m), by, NO_POOLS),
      within(src.jupiter([m]), by, { byMint: {}, receipts: [] }),
    ]);
  };
  let mint = pastedAddr;
  let [metaRes, tp, jupR] = await reads(mint);
  // no witness answered at all for a valid mint: ask once more before giving up
  let retried = false;
  if (src.mode === "live" && !coinByMint.has(mint) && !metaRes.meta && !jupR.byMint[mint] && jupR.receipts.length === 0) {
    retried = true;
    [metaRes, tp, jupR] = await reads(mint);
  }
  if (!coinByMint.has(mint) && !metaRes.meta && !jupR.byMint[mint]) {
    // not a token: maybe a pool or pair address
    const asPool = await src.resolvePool(mint);
    if (asPool) {
      ctx.add(asPool.receipt);
      mint = asPool.pool.baseMint;
      [metaRes, tp, jupR] = await reads(mint);
    }
  }
  if (src.isRecordedMint && !src.isRecordedMint(mint) && !src.isRecordedMint(pastedAddr))
    return { final: { kind: "unrecorded", recorded: src.recordedQueries?.() ?? [], ...base(mint) } };
  ctx.add(metaRes.receipt);
  ctx.add(tp.receipts);
  ctx.add(jupR.receipts);
  const jup = jupR.byMint[mint] ?? null;
  const jupDown = jupR.receipts.length === 0;

  const listed = coinByMint.get(mint);
  let chosen: { asset: Asset; others: CheckOk["otherCandidates"]; rule: CheckOk["rule"] } | null = null;
  let name: string;
  let symbol: string;
  if (listed) {
    name = listed.name;
    symbol = listed.symbol.toUpperCase();
    // CoinGecko maps this mint. Show it against the asset it is a version of, if we can tell; else itself.
    chosen = { asset: toAsset(listed), others: [], rule: "only" };
    if (isVersionName(listed.name))
      for (const guess of [parseVersion(listed.name).core, ...assetGuessesFromToken(listed.name.replace(/\(.*?\)/g, " "), "")]) {
        const c = await chooseAsset(src, guess, coins, rwas, ctx);
        if (c && c.asset.id !== listed.id && familyOnSolana(c.asset, coins).some((f) => f.mint === mint)) {
          chosen = c;
          break;
        }
      }
    if (src.isRecordedAsset && !src.isRecordedAsset(chosen.asset.id) && !src.isRecordedMint?.(mint))
      return { final: { kind: "unrecorded", recorded: src.recordedQueries?.() ?? [], ...base(mint) } };
  } else {
    // an allowlisted issuer mint keeps its recorded name, so its answer does not hang on a witness
    const allow = issuerMint(mint);
    name = metaRes.meta?.name || jup?.name || (allow?.rule === "mint" ? allow.name : "");
    symbol = metaRes.meta?.symbol || jup?.symbol || (allow?.rule === "mint" ? allow.symbol : "");
    // no name from any source: ask the chain itself. An address with no account, or one that is not a token
    // mint, is a plain answer ("not a known token") however busy the other sources are
    if (!name && !symbol && src.mode === "live") {
      const acc = await mintAccountState(mint);
      if (acc !== "mint" && acc !== "error") return { final: { kind: "nomatch", mint, unknownMint: acc, ...base(mint) } };
    }
    // no name from either witness: if Jupiter did not answer either, say the sources failed, not "no match"
    if (!name && !symbol && jupDown && src.mode === "live") return { final: { kind: "unavailable", reason: "error", mint, retried, ...base(mint) } };
    if (!name && !symbol) return { final: { kind: "nomatch", mint, ...base(mint) } };
    // a pasted token links to an asset only on an exact name or ticker match, never on a word inside its name
    for (const guess of pastedGuesses(name, symbol)) {
      const c = await chooseAsset(src, guess, coins, rwas, ctx, { exactOnly: true });
      if (!c) continue;
      if (src.isRecordedAsset && !src.isRecordedAsset(c.asset.id)) continue;
      // a ticker alone links a pasted token only to a famous coin: pump.fun tickers collide with obscure coins
      // (Proof of Wojak "POW" is a coin ranked #11,914), and that is no reason to call a token a copy
      const byName = norm(c.asset.name) === norm(guess) && norm(guess) !== norm(symbol);
      if (!byName && c.asset.kind === "coin") {
        const rank = (src.fallbackRanks?.() ?? {})[c.asset.id];
        if (rank == null || rank > FAMOUS_SYMBOL_RANK) continue;
      }
      chosen = c;
      break;
    }
    if (!chosen) {
      if (src.isRecordedAsset) return { final: { kind: "unrecorded", recorded: src.recordedQueries?.() ?? [], ...base(mint) } };
      const token = await tokenFacts(src, ctx, { mint, name, symbol }, tp.pools);
      return { final: { kind: "nomatch", tokenName: name, mint, token, ...base(mint) } };
    }
  }

  const { asset } = chosen;
  const family = familyOnSolana(asset, coins);
  const c = classify({ mint, name, symbol }, { asset, family, coinByMint, coins, jup, jupDown, src: { coins: coinsR.id } });
  const member = c.bucket === "real" ? c.member : undefined;
  let verdict = c.verdict;
  let reasons = c.reasons;
  if (!verdict) {
    // it does not use the name in a way that makes it a copy, and CoinGecko does not map it: say so
    verdict = "unsure";
    reasons = [...reasons, { key: "reason.mint_not_in_cg", src: coinsR.id }].slice(0, 4);
  }
  const pools: PoolRow[] = tp.pools
    .filter((p) => p.baseMint === mint)
    .map((p) => ({ ...p, reserve: { status: "not_read", why: "cap" } as ReserveRead, quoteUsd: null, agreement: "unknown" as const }))
    .sort((a, b) => (b.vol24Usd ?? 0) - (a.vol24Usd ?? 0));
  const dated = pools.filter((p) => p.createdAt).sort((a, b) => a.createdAt!.localeCompare(b.createdAt!));
  const focus: TokenRow = {
    ...emptyRow(mint, name, symbol),
    verdict,
    bucket: c.bucket === "real" || c.bucket === "copy" || c.bucket === "unsure" ? c.bucket : "unsure",
    reasons,
    jup,
    coinId: member?.coin.id ?? null,
    issuer: member ? member.issuer || null : null,
    pools,
    firstPool: dated[0] ?? null,
    vol24: pools.reduce((a, p) => a + (p.vol24Usd ?? 0), 0),
  };
  return {
    head: {
      query: rawQuery,
      mode: src.mode,
      snapshot: src.snapshot,
      mint,
      pasted: { from, mint },
      asset,
      others: chosen.others,
      rule: chosen.rule,
      case: caseOf(asset, family),
      focus,
      headline: mintHeadline(verdict, member, asset, family, reasons),
      receipts: ctx.list(),
      witnessDown: jupDown,
    },
  };
}

/**
 * The facts of a token that copies no famous name, read in one pass with its pools already in hand: what its
 * busiest pool really holds (RPC), who can still mint or freeze (CoinGecko's onchain token info, else the mint
 * account on chain), its holders and its launchpad. Live: no read may hold the answer past PASTE_READ_MS.
 */
async function tokenFacts(
  src: DataSource,
  ctx: Ctx,
  t: { mint: string; name: string; symbol: string },
  pools0: Pool[],
): Promise<TokenFacts> {
  const by = src.mode === "live" ? Date.now() + PASTE_READ_MS : undefined;
  const pools = pools0.filter((p) => p.baseMint === t.mint).map((p) => capPool({ ...p }, "unverified")).sort((a, b) => (b.liquidityUsd ?? 0) - (a.liquidityUsd ?? 0));
  const busiest = pools[0] ?? null;
  const [infoR, sol, res, acct] = await Promise.all([
    src.tokenInfo ? within(src.tokenInfo([t.mint], 1), by, { byMint: {} as Record<string, TokenInfo>, receipts: [] as Receipt[] }) : Promise.resolve({ byMint: {} as Record<string, TokenInfo>, receipts: [] as Receipt[] }),
    busiest ? within(src.solUsd(), by, { price: null, receipt: null }) : Promise.resolve({ price: null, receipt: null }),
    busiest ? within(src.reserves([busiest]), by, { byPool: {}, receipt: null }) : Promise.resolve({ byPool: {} as Record<string, ReserveRead>, receipt: null }),
    src.mintAccount ? within(src.mintAccount(t.mint), by, null) : Promise.resolve(null),
  ]);
  const info = infoR.byMint[t.mint] ?? null;
  ctx.add(infoR.receipts);
  ctx.add(sol.receipt);
  ctx.add(res.receipt);
  let pool: PoolRow | null = null;
  if (busiest) {
    const rr: ReserveRead = res.byPool[busiest.address] ?? { status: "not_read", why: res.receipt ? "layout" : "time" };
    const q = quoteUsd(rr, sol.price);
    pool = { ...busiest, reserve: rr, quoteUsd: q, agreement: shownVsMeasured(busiest.liquidityUsd, q) };
  }
  const first = pools.filter((p) => p.createdAt).sort((a, b) => a.createdAt!.localeCompare(b.createdAt!))[0] ?? null;
  // the mint account on chain is the ground truth; CoinGecko's onchain info says the same when it has it
  let mintAuthority = info?.mintAuthority ?? null;
  let freezeAuthority = info?.freezeAuthority ?? null;
  let authSrc: string | null = mintAuthority || freezeAuthority ? (info?.receiptId ?? null) : null;
  if (acct) {
    ctx.add(acct.receipt);
    mintAuthority = acct.mintAuthority ? "set" : "revoked";
    freezeAuthority = acct.freezeAuthority ? "set" : "revoked";
    authSrc = acct.receipt.id;
  }
  const onCurve = info?.launchpad ? !info.launchpad.completed : first ? (first.dex === "pump-fun" && !pools.some((p) => p.dex === "pumpswap") ? true : first.dex === "pump-fun" ? false : null) : null;
  return {
    mint: t.mint,
    name: t.name,
    symbol: t.symbol,
    launchpad: first ? dexLabel(first.dex) : null,
    onCurve,
    firstPool: first ? { at: first.createdAt!, dex: dexLabel(first.dex), address: first.address } : null,
    pool,
    holders: info?.holders ?? null,
    mintAuthority,
    freezeAuthority,
    src: { pools: busiest?.receiptId ?? null, info: info?.receiptId ?? null, authority: authSrc },
  };
}

/** Balances for the pasted mint's own pools, read before any other pool's. */
export async function readFocus(src: DataSource, head: MintHead, deadline?: number): Promise<{ focus: TokenRow; receipts: Receipt[] }> {
  const f = head.focus;
  if (f.verdict === "real" || !f.pools.length) return { focus: f, receipts: [] };
  const toRead = f.pools.slice(0, RESERVE_CAP);
  const [{ price: solUsd, receipt: solR }, reserves] = await Promise.all([
    within(src.solUsd(), deadline, { price: null, receipt: null }),
    within(src.reserves(toRead), deadline, { byPool: {}, receipt: null, timedOut: true } as Awaited<ReturnType<DataSource["reserves"]>> & { timedOut?: boolean }),
  ]);
  const cut = (reserves as { timedOut?: boolean }).timedOut === true;
  const pools = f.pools.map((p0) => {
    const p = capPool({ ...p0 }, f.verdict);
    const rr = reserves.byPool[p.address];
    if (rr) {
      const q = quoteUsd(rr, solUsd);
      return { ...p, reserve: rr, quoteUsd: q, agreement: shownVsMeasured(p.liquidityUsd, q) };
    }
    return cut && toRead.includes(p) ? { ...p, reserve: { status: "not_read", why: "time" } as ReserveRead } : p;
  });
  return { focus: { ...f, pools, firstPool: pools.find((p) => p.address === f.firstPool?.address) ?? f.firstPool }, receipts: [solR, reserves.receipt].filter(Boolean) as Receipt[] };
}

/** The pasted mint first, then the asset's own read (the same shared read its name page shows). */
export function composeMint(page: CheckOk, head: MintHead, f: { focus: TokenRow; receipts: Receipt[] } = { focus: head.focus, receipts: [] }): CheckOk {
  const onPage = [...page.real, ...page.copies, ...page.unsure].find((r) => r.mint === head.mint);
  let focus = f.focus;
  if (onPage && focus.verdict === "real") focus = { ...focus, market: onPage.market, issuer: onPage.issuer ?? focus.issuer };
  if (onPage && !focus.pools.length && onPage.pools.length) focus = { ...focus, pools: onPage.pools, firstPool: onPage.firstPool, vol24: onPage.vol24 };
  if (onPage?.security && !focus.security) focus = { ...focus, security: onPage.security };
  const receipts = new Map<string, Receipt>();
  for (const r of [...page.receipts, ...head.receipts, ...f.receipts]) if (!receipts.has(r.id)) receipts.set(r.id, r);
  const real = new Set(page.real.map((x) => x.coinId));
  return {
    ...page,
    kind: "mint",
    query: head.query,
    pasted: head.pasted,
    rule: head.rule,
    otherCandidates: head.others.filter((o) => o.id !== page.asset.asset.id && !real.has(o.id)),
    focus,
    headline: head.headline,
    assetHeadline: page.headline,
    receipts: Array.from(receipts.values()),
  };
}

export async function checkWith(src: DataSource, rawQuery: string, stage: Stage = {}): Promise<CheckResult> {
  const input = parseInput(rawQuery);
  if (input.kind === "address" || input.kind === "dexpair") {
    const start = await mintHead(src, rawQuery);
    if ("final" in start) return start.final;
    const head = start.head;
    stage.onMint?.(head);
    const [page, f] = await Promise.all([checkInner(src, `cg:${head.asset.kind}:${head.asset.id}`, stage), readFocus(src, head, stage.deadline)]);
    if (page.kind !== "asset" && page.kind !== "mint") return { ...page, query: rawQuery, pasted: head.pasted };
    return composeMint(page, head, f);
  }
  return checkInner(src, rawQuery, stage);
}

const stageLog = (id: string) => {
  const t0 = Date.now();
  return process.env.WARBECK_DEBUG_STAGES === "1" ? (what: string) => console.log(`[stage] ${id} ${what} +${Date.now() - t0} ms`) : () => {};
};

async function checkInner(src: DataSource, rawQuery: string, stage: Stage): Promise<CheckResult> {
  const mark = stageLog(rawQuery);
  const ctx = new Ctx();
  const base = () => ({ query: rawQuery, mode: src.mode, snapshot: src.snapshot, receipts: ctx.list() });
  const input: ParsedInput = parseInput(rawQuery);
  // the two lists load together: on a cold instance each may wait its full STALE_AFTER_MS, never one after the other
  const [{ coins, receipt: coinsR }, { rwas, receipt: rwaR }] = await Promise.all([src.coins(), src.rwas()]);
  ctx.add(coinsR);
  ctx.add(rwaR);
  mark(`lists${coinsR.index ? " (bundled map)" : ""}`);

  if (input.kind === "evm") {
    const pasted: Pasted = { from: input.from, evm: input.address };
    const coin = await coinForContract(src, ctx, input.address, coins);
    if (!coin) return { kind: "nomatch", evm: input.address, pasted, ...base() };
    const asset = toAsset(coin);
    if (src.isRecordedAsset && !src.isRecordedAsset(asset.id)) return { kind: "unrecorded", recorded: src.recordedQueries?.() ?? [], pasted, ...base() };
    const page = await assetPage(src, ctx, `cg:coin:${coin.id}`, asset, [], "only", coins, coinsR.id, null, stage);
    return { ...page, query: rawQuery, pasted, receipts: ctx.list() };
  }

  if (input.kind === "text" && input.tx) return { kind: "nomatch", tx: true, ...base() };
  if (input.kind === "text" && input.link) return { kind: "nomatch", pasted: { from: input.link }, ...base() };
  if (input.kind === "text" && notSolanaAddress(input.text)) return { kind: "nomatch", notSolana: true, ...base() };
  if (input.kind === "text") {
    const chosen = await chooseAsset(src, input.text, coins, rwas, ctx);
    mark(`chosen ${chosen?.asset.id ?? "none"}`);
    if (!chosen) return { kind: "nomatch", suggest: suggest(input.text, coins, rwas, src), ...base() };
    if (src.isRecordedAsset && !src.isRecordedAsset(chosen.asset.id))
      return { kind: "unrecorded", recorded: src.recordedQueries?.() ?? [], ...base() };
    const page = await assetPage(src, ctx, input.text, chosen.asset, chosen.others, chosen.rule, coins, coinsR.id, null, stage);
    return { ...page, receipts: ctx.list() };
  }
  throw new Error("addresses go through mintHead");
}

function isTransient(e: unknown): boolean {
  if (e instanceof HttpError) return e.status === 429 || e.status >= 500 || e.status === 401 || e.status === 403;
  return true; // network errors, timeouts
}

/** Reads stop at the soft budget and the page says what is still unread. */
export const SOFT_BUDGET_MS = 12_000;
/** Nothing runs past this: the page shows a plain "took too long" state. */
export const HARD_CAP_MS = 25_000;

/**
 * "Gold itself is not on Solana" is a negative opening, like "Native Bitcoin is not on Solana": no verdict badge on
 * the headline. Each listed token keeps its own Real badge below. A side with 0 tokens is not printed.
 */
function commodityHeadline(name: string, b: number, f: number): CheckOk["headline"] {
  const vars = { name, lname: name.toLowerCase(), b, f, n: b + f };
  const key =
    b && f ? "headline.commodity_split"
    : b ? (b === 1 ? "headline.commodity_backed_one" : "headline.commodity_backed_only")
    : f === 1 ? "headline.commodity_funds_one" : "headline.commodity_funds_only";
  return { verdict: null, key, vars };
}

export async function check(query: string, opts: CheckOpts, stage: Stage = {}): Promise<CheckResult> {
  const q = query.trim() || "QRL";
  if (opts.mode === "replay") return checkWith(new ReplaySource(opts.snapshot ?? DEFAULT_SNAPSHOT), q, stage);
  const started = Date.now();
  const st: Stage = { ...stage, deadline: stage.deadline ?? started + SOFT_BUDGET_MS };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<CheckResult>((res) => {
    timer = setTimeout(() => res({ kind: "unavailable", reason: "slow", query: q, mode: "live", receipts: [] }), Math.max(0, started + HARD_CAP_MS - Date.now()));
  });
  try {
    return await Promise.race([checkLive(q, st), slow]);
  } finally {
    clearTimeout(timer);
  }
}

async function checkLive(q: string, stage: Stage): Promise<CheckResult> {
  try {
    const r = await checkWith(new LiveSource(), q, stage);
    if ((r.kind === "asset" || r.kind === "mint") && r.counts.pages === 0) {
      // the pool search did not answer at all: if this query is in the recording, show that, labelled
      const replayed = await checkWith(new ReplaySource(DEFAULT_SNAPSHOT), q);
      if (replayed.kind === "asset" || replayed.kind === "mint") return { ...replayed, fallback: "error" };
    }
    return r;
  } catch (e) {
    if (!isTransient(e)) throw e;
    const reason = e instanceof HttpError && e.status === 429 ? "rate_limit" : "error";
    const replayed = await checkWith(new ReplaySource(DEFAULT_SNAPSHOT), q, stage);
    if (replayed.kind === "unrecorded" || replayed.kind === "nomatch")
      return { kind: "unavailable", reason, query: q, mode: "live", receipts: [] };
    return { ...replayed, fallback: reason };
  }
}
