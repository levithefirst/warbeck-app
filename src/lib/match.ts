/**
 * Pure identity rules. No network here, so every rule is unit-tested.
 *
 * Real     = CoinGecko's map says this Solana mint is that asset (or a listed version of it).
 * Copy     = the token uses the asset's name, and CoinGecko maps no such mint to the asset.
 * Not sure = sources disagree or data is missing (for example Jupiter verified, CoinGecko unmapped).
 * Identity only. Never safety.
 */
import { issuerMint } from "./issuers";
import { containsWords, memo, norm, normSymbol, spacedLetters } from "./normalize";
import { lookalikeFindings, skeleton, type Mark } from "./lookalike";
import type { Coin, JupInfo, Rwa } from "./types";
import PRIVATE_JSON from "../data/private-names.json";

const PRIVATE = PRIVATE_JSON as { names: Array<{ id: string; name: string; symbol: string; aliases?: string[] }> };

export type Verdict = "real" | "copy" | "unsure";

export interface Reason {
  key: string;
  vars?: Record<string, string | number>;
  /** receipt id this reason was read from */
  src?: string;
  /** a second receipt, when a reason compares two reads (a copy's listed links against the real coin's) */
  src2?: string;
  /** a lookalike-name reason: the name or ticker as read, and where its odd characters are */
  look?: { field: "name" | "symbol"; text: string; marks: Mark[] };
}

export interface Asset {
  kind: "coin" | "rwa";
  id: string;
  name: string;
  symbol: string;
  /** platforms for a coin; empty for an RWA (the stock itself has no contract) */
  platforms: Record<string, string>;
  assetType?: string;
}

export interface Candidate extends Asset {
  tier: number;
  isVersion: boolean;
  /** found by a looser rule (first word of a longer name, or a company suffix taken off): it wins only by a 10x better rank */
  loose?: boolean;
}

/** Words a person adds to a name that CoinGecko leaves off: "tesla inc", "usd coin", "circle corp". */
const QUERY_SUFFIX = /\s+(inc|incorporated|corp|corporation|co|ltd|plc|company|coin|token|stock|shares?)$/;
/** CoinGecko's own former names, as in "Gram (prev. Toncoin)". */
const PREV_NAME = /\(\s*(?:prev\.?|previously|formerly)\s+([^)]+)\)/i;

/** The names a coin is known by: its name without a "(prev. X)" note, and X. */
export function coinNames(name: string): string[] {
  return coinNamesMemo(name);
}
const coinNamesMemo = memo((name: string): string[] => Object.freeze(coinNamesUncached(name)) as string[]);
function coinNamesUncached(name: string): string[] {
  const prev = name.match(PREV_NAME)?.[1];
  const main = name.replace(PREV_NAME, "").trim();
  return prev ? [main, prev.trim()] : [main];
}

import retired from "@/data/retired-bridges.json";
import commodityCats from "@/data/commodity-categories.json";

/* ------------------------------------------------------------------------------------------------
 * Listed versions
 * ----------------------------------------------------------------------------------------------*/

/** Words that make a name a wrapped or bridged crypto version. */
const WRAP_WORD = /\b(wrapped|bridged)\b/i;
/**
 * Parenthesised labels that name a bridge, as in "Ethereum (Wormhole)". A bare chain label such as
 * "(Solana)" is only CoinGecko telling two coins apart ("Pepe (Solana)" is its own coin), so it is
 * not a version marker on its own.
 */
const BRIDGE_LABEL = /\b(wormhole|portal|allbridge|omnibridge|sollet|bridged|wrapped|mayan|debridge|layerzero|axelar)\b/i;
/** Markers of a tokenized stock or fund product, in a suffix or a parenthesis. */
const STOCK_MARK = /\b(backpack securities|securitize|ondo|dinari|xstock|rstock|bstocks?|prestocks|robinhood token|tokenized (stock|etf)|securities|stove|eqx|anchored|coinbase tokenized)\b/i;
/** Fund and derivative products. These never count as the asset itself. */
const FUND_RX = /\b(etf|etn|fund|trust|strategy|leveraged|inverse|futures|basket|index|yield)\b|(^|[\s(-])-?\d+(\.\d+)?x\b/i;
/** Company-form suffixes that do not change which company it is. */
const CORP_SUFFIX = /\s*,?\s*\b(pbc|inc|corp|corporation|ltd|plc|holdings|global|group|co)\b\.?\s*$/i;

const RETIRED: Array<{ word: string; name: string }> = (retired as { bridges: Array<{ word: string; name: string }> }).bridges;

export function retiredBridge(name: string): string | null {
  for (const b of RETIRED) if (new RegExp(`\\b${b.word}\\b`, "i").test(name)) return b.name;
  return null;
}

export interface ParsedVersion {
  /** the name with issuer, bridge and product words taken off */
  core: string;
  /** who issued or bridged it, for display */
  issuer: string;
  /** what kind of listed version the name says it is */
  marker: "wrapped" | "stock" | null;
}

/** Read a coin name as a possible listed version. Pure text work; the decision is in versionOf(). */
export function parseVersion(coinName: string): ParsedVersion {
  return parseVersionMemo(coinName);
}
const parseVersionMemo = memo((n: string): ParsedVersion => Object.freeze(parseVersionUncached(n)));
function parseVersionUncached(coinName: string): ParsedVersion {
  let name = coinName.trim();
  let label = "";
  // "Apple • Robinhood Token"
  const bullet = name.match(/^(.*?)\s*[•·]\s*(.+)$/);
  if (bullet) {
    name = bullet[1];
    label = bullet[2];
  }
  // trailing "(...)"
  const paren = name.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  if (paren) {
    name = paren[1];
    label = label || paren[2];
  }
  let marker: ParsedVersion["marker"] = null;
  let issuer = "";
  // "Anthropic xStock", "NVIDIA rStock", "Anthropic PreStocks"
  const suffix = name.match(/^(.*?)\s+(xstock|rstock|bstock|prestocks)$/i);
  if (suffix) {
    name = suffix[1];
    marker = "stock";
    issuer = suffix[2];
  }
  // "<Issuer> Wrapped <X>", "OmniBridge Bridged Zcash", "Wrapped BNB"
  const wrap = name.match(/^(.*?)\b(wrapped|bridged)\b\s+(.+)$/i);
  if (!marker && wrap) {
    marker = "wrapped";
    issuer = wrap[1].trim();
    name = wrap[3];
  }
  if (label) {
    if (!marker && STOCK_MARK.test(label)) {
      marker = "stock";
      issuer = label;
    } else if (BRIDGE_LABEL.test(label) || WRAP_WORD.test(label) || (marker === "wrapped" && /^\s*solana\s*$/i.test(label))) {
      if (!marker) marker = "wrapped";
      const l = label.replace(/\bsolana\b/i, "").trim();
      if (!issuer && l) issuer = l;
    } else if (!marker) {
      // an unknown parenthesis ("Billy (Bitcoin)") is part of the name, not a version label
      name = coinName.trim();
    }
  }
  if (!marker && WRAP_WORD.test(name)) marker = "wrapped";
  return { core: name.replace(/\s+/g, " ").trim(), issuer: cleanIssuer(issuer), marker };
}

const ISSUER_ALIASES: Record<string, string> = {
  xstock: "Backed xStock",
  prestocks: "PreStocks",
  bstock: "bStocks",
  bstocks: "bStocks",
  rstock: "rStock",
  ondo: "Ondo",
  securitize: "Securitize",
  dinari: "Dinari",
  "robinhood token": "Robinhood",
  "backpack securities": "Backpack Securities",
};

function cleanIssuer(s: string): string {
  const t = s
    .replace(/\btokenized\s+(stock|etf)\b/i, "")
    .replace(/\btokenized\b/i, "")
    .replace(/\s+/g, " ")
    .trim();
  return ISSUER_ALIASES[norm(t)] ?? ISSUER_ALIASES[norm(s)] ?? t;
}

/** The asset's name without "(Pre-IPO)" and company-form suffixes. */
export function assetCore(name: string): string {
  return name.replace(/\(pre-?ipo\)/i, "").replace(CORP_SUFFIX, "").trim();
}

function sameCore(a: string, b: string): boolean {
  return norm(assetCore(a)) === norm(assetCore(b));
}

export type VersionVerdict =
  | { ok: true; issuer: string }
  | { ok: false; why: "not_version" | "core_mismatch" | "fund" | "retired_bridge" | "wrong_kind" };

/**
 * Is this CoinGecko coin a listed version of the asset? Counts as one only if all hold:
 * 1. The name marks it as a version: "Wrapped X", "<Issuer> Wrapped X", "Bridged X", "X (Wormhole)"
 *    for a coin; "X (Ondo Tokenized Stock)", "X xStock", "X • Robinhood Token" for a stock.
 * 2. With those words and the issuer taken off, what is left equals the asset's name or ticker.
 *    Containing the name is not enough: "Bridged Zcash (Solana)" is not Solana, and
 *    "Fidelity Solana Fund (Ondo Tokenized)" is not Solana.
 * 3. It is not a fund or derivative product (ETF, Trust, Strategy, 2x, Leveraged, ...), unless the
 *    asset itself is such a fund.
 * 4. It was not issued through a retired bridge (src/data/retired-bridges.json).
 * A coin's own platforms map, when it has a Solana mint, is the stronger signal and is handled
 * by familyOnSolana(); this function is the most conservative reading of a name.
 */
export function versionOf(coin: Pick<Coin, "id" | "name" | "symbol">, asset: Asset): VersionVerdict {
  if (coin.id === asset.id) return { ok: false, why: "not_version" };
  const p = parseVersion(coin.name);
  if (!p.marker) return { ok: false, why: "not_version" };
  if (asset.kind === "coin" && p.marker !== "wrapped") return { ok: false, why: "wrong_kind" };
  if (asset.kind === "rwa" && p.marker !== "stock") return { ok: false, why: "wrong_kind" };
  const core = p.core;
  const coreMatches =
    sameCore(core, asset.name) ||
    normSymbol(core.replace(/\s+/g, "")) === normSymbol(asset.symbol) ||
    // tokenized stocks keep the ticker: "State Street SPDR S&P 500 ETF Trust (Backpack Securities)" is SPY
    (asset.kind === "rwa" && stockTickerOf(coin.symbol) === normSymbol(asset.symbol));
  if (!coreMatches) return { ok: false, why: "core_mismatch" };
  const assetIsFund = FUND_RX.test(asset.name) || asset.assetType === "etf";
  if (!assetIsFund && (FUND_RX.test(core) || FUND_RX.test(p.issuer.replace(/\btrust\b/i, "")))) return { ok: false, why: "fund" };
  if (retiredBridge(coin.name)) return { ok: false, why: "retired_bridge" };
  return { ok: true, issuer: p.issuer };
}

/** "tslax" (xStock), "tslaon" (Ondo), "nvdar" (rStock) back to the ticker. */
function stockTickerOf(sym: string): string {
  const s = normSymbol(sym);
  return s.replace(/(on|x|r|b)$/, "") || s;
}

export function isVersionName(name: string): boolean {
  return parseVersion(name).marker !== null;
}

export function solanaMint(platforms: Record<string, string> | undefined): string | null {
  const m = platforms?.solana;
  return m && m.trim() ? m.trim() : null;
}

/** Chains a coin lives on, from CoinGecko's platforms map. Empty keys are dropped. */
export function chainsOf(platforms: Record<string, string> | undefined): string[] {
  return Object.entries(platforms ?? {})
    .filter(([k, v]) => k && v)
    .map(([k]) => k);
}

/** Map every Solana mint in CoinGecko's coin list to its coin. */
export function indexBySolanaMint(coins: Coin[]): Map<string, Coin> {
  const m = new Map<string, Coin>();
  for (const c of coins) {
    const mint = solanaMint(c.platforms);
    if (mint) m.set(mint, c);
  }
  return m;
}

export interface Resolution {
  asset: Asset;
  /** the other exact matches, best first, for the "Did you mean" chips */
  alternatives: Array<Asset & { rank: number | null }>;
  /** which rule picked the asset, in words for the page */
  rule: "only" | "stock_ticker" | "lowest_rank" | "tie";
  rank: number | null;
  /** a far better-ranked coin the query is the start of ("ton" and Toncoin): offered as "Did you mean" */
  better?: Asset & { rank: number | null };
}

/** Every coin or RWA whose name or ticker equals the query (case and $ ignored). RWAs for one company merge. */
/** Candidates whose name or ticker looks the same as the query once lookalike digits and pairs are read as letters. */
function skeletonMatches(query: string, coins: Coin[], rwas: Rwa[]): Candidate[] {
  const sk = skeleton(query);
  if (sk.length < 3) return [];
  const out: Candidate[] = [];
  for (const r of rwas) {
    if (skeleton(assetCore(r.name)) === sk || skeleton(r.symbol) === sk) out.push({ kind: "rwa", id: r.id, name: assetCore(r.name), symbol: r.symbol, platforms: {}, assetType: r.asset_type, tier: 0, isVersion: false });
  }
  for (const c of coins) {
    const byName = coinNames(c.name).some((n) => skeleton(n) === sk);
    if (byName || skeleton(c.symbol) === sk) out.push({ kind: "coin", id: c.id, name: c.name, symbol: c.symbol, platforms: c.platforms ?? {}, tier: byName ? 0 : 1, isVersion: isVersionName(c.name) });
  }
  return out;
}

export function exactMatches(query: string, coins: Coin[], rwas: Rwa[]): Candidate[] {
  // "cg:coin:<id>" or "cg:rwa:<id>" names one CoinGecko entry exactly (used by the Did-you-mean chips)
  const byId = query.trim().match(/^cg:(coin|rwa):([a-z0-9-]+)$/i);
  if (byId) {
    const id = byId[2].toLowerCase();
    if (byId[1].toLowerCase() === "rwa") {
      const r = rwas.find((x) => x.id === id);
      if (!r) {
        const p = id.startsWith(PRIVATE_PREFIX) ? PRIVATE.names.find((x) => x.id === id.slice(PRIVATE_PREFIX.length)) : null;
        return p ? [privateName(p.name)!] : [];
      }
      // the same pre-IPO rule as a typed name: a company with a "(Pre-IPO)" record is pre-IPO by id too (final brief item 19)
      const core = norm(assetCore(r.name));
      const isPre = rwas.some((x) => /\(pre-?ipo\)/i.test(x.name) && norm(assetCore(x.name)) === core);
      return [{ kind: "rwa", id: r.id, name: assetCore(r.name), symbol: r.symbol, platforms: {}, assetType: isPre ? "pre-ipo" : r.asset_type, tier: 0, isVersion: false }];
    }
    const c = coins.find((x) => x.id === id);
    return c ? [{ kind: "coin", id: c.id, name: c.name, symbol: c.symbol, platforms: c.platforms ?? {}, tier: 0, isVersion: isVersionName(c.name) }] : [];
  }
  const q = norm(query);
  const qs = normSymbol(query).replace(/\s+/g, "");
  if (!q) return [];
  const strict = matchesFor(q, qs, coins, rwas);
  if (strict.length) return strict;
  // nothing exact: the CoinGecko id ("cosmos", "usd-coin"), then the words a person adds ("tesla inc")
  const slug = q.replace(/\s+/g, "-");
  const coinId = coins.find((c) => c.id === slug);
  if (coinId) return [{ kind: "coin", id: coinId.id, name: coinId.name, symbol: coinId.symbol, platforms: coinId.platforms ?? {}, tier: 0, isVersion: isVersionName(coinId.name) }];
  const rwaId = rwas.find((r) => r.id === slug);
  if (rwaId) return matchesFor(norm(rwaId.name), normSymbol(rwaId.symbol), [], rwas).filter((c) => c.id === rwaId.id || norm(c.name) === norm(assetCore(rwaId.name)));
  const bare = q.replace(QUERY_SUFFIX, "");
  if (bare !== q && bare) {
    const m = matchesFor(bare, bare.replace(/\s+/g, ""), coins, rwas).filter((c) => c.tier === 0);
    if (m.length) return m;
  }
  // CoinGecko lists nothing by this name: a famous private company or product gets a verdict, not a 404
  const priv = privateName(q) ?? (bare !== q ? privateName(bare) : null);
  return priv ? [priv] : [];
}

/** The private-name id prefix: "cg:rwa:private-deepseek" names one exactly. */
export const PRIVATE_PREFIX = "private-";

/** A famous private company or product (bundled list), by name or alias only, never by a bare ticker. */
export function privateName(q: string): Candidate | null {
  const n = norm(q);
  const hit = PRIVATE.names.find((x) => norm(x.name) === n || (x.aliases ?? []).some((a) => norm(a) === n) || x.id === n.replace(/\s+/g, "-"));
  return hit ? { kind: "rwa", id: `${PRIVATE_PREFIX}${hit.id}`, name: hit.name, symbol: hit.symbol, platforms: {}, assetType: "private", tier: 0, isVersion: false } : null;
}

/**
 * Looser matches, tried next to the exact ones: a longer name that starts with the query as its first word
 * ("circle" for Circle Internet Group, "pudgy" for Pudgy Penguins). They win only by a 10x better rank.
 */
export function looseMatches(query: string, coins: Coin[], rwas: Rwa[]): Candidate[] {
  const q = norm(query);
  if (q.length < 3 || q.includes(" ")) return [];
  const out: Candidate[] = [];
  const first = (n: string) => {
    const w = norm(n).split(" ");
    return w.length >= 2 && w[0] === q;
  };
  for (const r of rwas) {
    if (/\(pre-?ipo\)/i.test(r.name) || !first(assetCore(r.name))) continue;
    out.push({ kind: "rwa", id: r.id, name: assetCore(r.name), symbol: r.symbol, platforms: {}, assetType: r.asset_type, tier: 2, isVersion: false, loose: true });
  }
  for (const c of coins) {
    if (isVersionName(c.name) || !coinNames(c.name).some(first)) continue;
    out.push({ kind: "coin", id: c.id, name: c.name, symbol: c.symbol, platforms: c.platforms ?? {}, tier: 2, isVersion: false, loose: true });
  }
  return out;
}

/** A coin whose name is the query plus "coin", "token" or "network" ("ton" and Toncoin): offered, never picked. */
export function compoundNames(query: string, coins: Coin[]): Coin[] {
  const q = norm(query).replace(/\s+/g, "");
  if (q.length < 2) return [];
  const rx = new RegExp(`^${q.replace(/[^a-z0-9]/g, "")}\\s?(coin|token|network|chain|protocol|finance)$`);
  return coins.filter((c) => !isVersionName(c.name) && coinNames(c.name).some((n) => rx.test(norm(n))));
}

function matchesFor(q: string, qs: string, coins: Coin[], rwas: Rwa[]): Candidate[] {
  const out: Candidate[] = [];
  const seenRwa = new Map<string, Candidate>();
  const preIpo = new Set(rwas.filter((r) => /\(pre-?ipo\)/i.test(r.name)).map((r) => norm(assetCore(r.name))));
  for (const r of rwas) {
    const byName = norm(r.name) === q || norm(assetCore(r.name)) === q;
    const bySym = normSymbol(r.symbol) === qs;
    if (!byName && !bySym) continue;
    const key = norm(assetCore(r.name));
    const isPre = preIpo.has(key);
    const cand: Candidate = {
      kind: "rwa",
      id: r.id,
      name: assetCore(r.name),
      symbol: r.symbol,
      platforms: {},
      assetType: isPre ? "pre-ipo" : r.asset_type,
      tier: byName ? 0 : 1,
      isVersion: false,
    };
    const prev = seenRwa.get(key);
    // one company, one entry: prefer the record without "(Pre-IPO)" in its name (it has the ticker)
    if (!prev || (/\(pre-?ipo\)/i.test(rwas.find((x) => x.id === prev.id)?.name ?? "") && !/\(pre-?ipo\)/i.test(r.name))) {
      if (prev) cand.tier = Math.min(prev.tier, cand.tier);
      seenRwa.set(key, cand);
    } else prev.tier = Math.min(prev.tier, cand.tier);
  }
  out.push(...seenRwa.values());
  for (const c of coins) {
    const byName = coinNames(c.name).some((n) => norm(n) === q);
    const bySym = normSymbol(c.symbol) === qs;
    if (byName || bySym)
      out.push({ kind: "coin", id: c.id, name: c.name, symbol: c.symbol, platforms: c.platforms ?? {}, tier: byName ? 0 : 1, isVersion: isVersionName(c.name) });
  }
  return out;
}

/** Back-compat name used by did-you-mean and older callers. */
export const findCandidates = exactMatches;

/** Coins that are listed versions of this RWA on any chain (for its rank and "lives on"). */
export function rwaVersions(asset: Asset, coins: Coin[]): Coin[] {
  return coins.filter((c) => versionOf(c, asset).ok);
}

/**
 * Pick the asset a query means, from its exact matches:
 * (a) if a stock has the exact ticker and the best-ranked plain coin with that ticker is not in the
 *     top 100 by market cap (or has no rank), the stock wins (TSLA is Tesla, not a memecoin);
 * (b) otherwise the lowest market-cap rank wins; a stock's rank is the best rank among its listed versions;
 * (c) ties: plain asset before a listed version, a stock before an unranked coin, then the shorter name.
 */
export function resolveAsset(query: string, coins: Coin[], rwas: Rwa[], ranks: Record<string, number | null | undefined>, opts: { exactOnly?: boolean } = {}): Resolution | null {
  let exact = exactMatches(query, coins, rwas);
  // a pasted token with swapped digits or letter pairs ("S0lana") still points at the coin it imitates
  if (!exact.length && opts.exactOnly) exact = skeletonMatches(query, coins, rwas);
  const loose = opts.exactOnly ? [] : looseMatches(query, coins, rwas);
  const res = exact.length ? pickFrom(query, exact, coins, ranks) : null;
  // a company first: "circle" is Circle Internet Group before Circle's own fund coin
  const looseRwa = loose.filter((c) => c.kind === "rwa");
  const lr = loose.length ? pickFrom(query, looseRwa.length ? looseRwa : loose, coins, ranks) : null;
  // a looser match wins only by a 10x better rank, when nothing exact has a rank and it is a company, or when nothing matched exactly
  let out = res;
  const exactRank = res?.rank ?? Number.POSITIVE_INFINITY;
  if (lr && (!res || (lr.rank != null && lr.rank * 10 <= exactRank) || (exactRank === Number.POSITIVE_INFINITY && lr.asset.kind === "rwa" && !exact.some((c) => c.kind === "rwa"))))
    out = { ...lr, rule: res ? "lowest_rank" : lr.rule };
  if (!out) return null;
  // every exact match is a bridged copy of one coin, none on Solana ("usdc.e"): the coin itself is meant
  if (out === res && exact.every((c) => c.isVersion) && !out.asset.platforms?.solana) {
    const core = parseVersion(out.asset.name).core;
    const base = pickFrom(core, exactMatches(core, coins, rwas).filter((c) => !c.isVersion), coins, ranks);
    if (base) out = { ...base, rule: "lowest_rank" };
  }
  const won = out;
  // "ton" picks Tokamak by its ticker; Toncoin, 10x better ranked, is offered first
  const better = compoundNames(query, coins)
    .map((c) => ({ c, rank: ranks[c.id] ?? null }))
    .filter((x) => x.c.id !== won.asset.id && x.rank != null && x.rank * 10 <= (won.rank ?? Number.POSITIVE_INFINITY))
    .sort((a, b) => a.rank! - b.rank!)[0];
  if (better) out = { ...out, better: { kind: "coin", id: better.c.id, name: coinNames(better.c.name).find((n) => norm(n).startsWith(norm(query))) ?? coinNames(better.c.name)[0], symbol: better.c.symbol, platforms: better.c.platforms ?? {}, rank: better.rank } };
  return out;
}

function pickFrom(query: string, cands: Candidate[], coins: Coin[], ranks: Record<string, number | null | undefined>): Resolution | null {
  if (!cands.length) return null;
  const rankOf = (c: Candidate): number | null => {
    if (c.kind === "coin") return ranks[c.id] ?? null;
    let best: number | null = null;
    for (const v of rwaVersions(c, coins)) {
      const r = ranks[v.id];
      if (r != null && (best == null || r < best)) best = r;
    }
    return best;
  };
  const scored = cands.map((c) => ({ c, rank: rankOf(c) }));
  const R = (x: { rank: number | null }) => x.rank ?? Number.POSITIVE_INFINITY;
  const plainCoins = scored.filter((x) => x.c.kind === "coin" && !x.c.isVersion);
  const bestCoin = plainCoins.filter((x) => normSymbol(x.c.symbol) === normSymbol(query).replace(/\s+/g, "")).sort((a, b) => R(a) - R(b))[0];
  const stockByTicker = scored.find((x) => x.c.kind === "rwa" && normSymbol(x.c.symbol) === normSymbol(query).replace(/\s+/g, ""));
  const onSol = (x: { c: Candidate }) => (x.c.platforms?.solana ? 0 : 1);
  const sorted = [...scored].sort((a, b) => {
    if (a.c.isVersion !== b.c.isVersion) return a.c.isVersion ? 1 : -1;
    // among wrapped or bridged versions with the ticker (WBTC, WETH, USDC.e), the one on Solana first
    if (a.c.isVersion && onSol(a) !== onSol(b)) return onSol(a) - onSol(b);
    if (R(a) !== R(b)) return R(a) - R(b);
    if (a.c.kind !== b.c.kind) return a.c.kind === "rwa" ? -1 : 1;
    if (a.c.tier !== b.c.tier) return a.c.tier - b.c.tier;
    return a.c.name.length - b.c.name.length;
  });
  let winner = sorted[0];
  let rule: Resolution["rule"] = scored.length === 1 ? "only" : "lowest_rank";
  if (stockByTicker && (!bestCoin || bestCoin.rank == null || bestCoin.rank > 100)) {
    winner = stockByTicker;
    rule = "stock_ticker";
  } else if (sorted.length > 1 && R(sorted[0]) === Number.POSITIVE_INFINITY) rule = "tie";
  // listed versions of the winner are not alternatives: they show up as its Real tokens
  // Chips only for matches a person could plausibly mean: a stock, a coin in the top 300 by market cap,
  // or any plain coin when a stock won on its ticker (TSLA6900 next to Tesla).
  const alternatives = sorted
    .filter((x) => x !== winner && !(x.c.kind === "coin" && versionOf(x.c, winner.c).ok))
    .filter((x) => x.c.kind === "rwa" || (x.rank != null && x.rank <= 300) || (rule === "stock_ticker" && !x.c.isVersion))
    .map((x) => ({ ...strip(x.c), rank: x.rank }));
  return { asset: strip(winner.c), alternatives, rule, rank: winner.rank };
}

function strip(c: Candidate): Asset {
  return { kind: c.kind, id: c.id, name: c.name, symbol: c.symbol, platforms: c.platforms, assetType: c.assetType };
}

/** Kept for tests that rank a candidate list directly. */
export function rankCandidates(cands: Candidate[], ranks: Record<string, number | null | undefined>): Candidate[] {
  const r = (c: Candidate) => ranks[c.id] ?? Number.POSITIVE_INFINITY;
  return [...cands].sort((a, b) => {
    if (a.isVersion !== b.isVersion) return a.isVersion ? 1 : -1;
    if (r(a) !== r(b)) return r(a) - r(b);
    if (a.kind !== b.kind) return a.kind === "rwa" ? -1 : 1;
    if (a.tier !== b.tier) return a.tier - b.tier;
    return a.name.length - b.name.length;
  });
}

export interface FamilyMember {
  coin: Coin;
  mint: string;
  issuer: string;
  self: boolean;
  /** for a commodity: a token backed by it (CoinGecko's "Tokenized Gold"), or a fund that holds it (an ETP) */
  role?: "backed" | "fund";
}

/** CoinGecko's commodity categories, read 6 Dec 2026 (src/data/commodity-categories.json). */
export function commodityRole(asset: Asset, coinId: string): "backed" | "fund" | null {
  if (asset.kind !== "rwa" || (asset.assetType ?? "").toLowerCase() !== "commodity") return null;
  const backed = (commodityCats.backed as Record<string, { ids: string[] }>)[asset.id]?.ids ?? [];
  if (backed.includes(coinId)) return "backed";
  if (commodityCats.funds.ids.includes(coinId)) return "fund";
  return null;
}

/** Wrapped SOL: pools quote against it, and CoinGecko maps it as its own coin ("wrapped-solana"). */
export const WSOL_MINT = "So11111111111111111111111111111111111111112";

/**
 * The asset's Solana presence according to CoinGecko: its own Solana mint (platforms.solana), plus
 * coins that versionOf() accepts as listed versions. For SOL itself, the wrapped SOL mint.
 */
export function familyOnSolana(asset: Asset, coins: Coin[]): FamilyMember[] {
  const out: FamilyMember[] = [];
  const own = solanaMint(asset.platforms);
  if (asset.kind === "coin" && own) {
    const self = coins.find((c) => c.id === asset.id);
    if (self) out.push({ coin: self, mint: own, issuer: "", self: true });
  }
  if (asset.kind === "coin" && asset.id === "solana") {
    const w = coins.find((c) => solanaMint(c.platforms) === WSOL_MINT);
    out.push({ coin: w ?? { id: "wrapped-solana", name: "Wrapped SOL", symbol: "wsol", platforms: { solana: WSOL_MINT } }, mint: WSOL_MINT, issuer: "", self: true });
    return out;
  }
  // A coin with its own Solana mint has no need for wrapped versions on Solana.
  if (asset.kind === "coin" && own) return out;
  for (const c of coins) {
    const mint = solanaMint(c.platforms);
    if (!mint || out.some((f) => f.mint === mint)) continue;
    const role = commodityRole(asset, c.id);
    if (role === "backed") {
      // a gold-backed token is its own product: its issuer is its name (PAX Gold, Tether Gold)
      out.push({ coin: c, mint, issuer: parseVersion(c.name).issuer || c.name, self: false, role });
      continue;
    }
    const v = versionOf(c, asset);
    if (!v.ok) continue;
    out.push({ coin: c, mint, issuer: v.issuer, self: false, ...(role ? { role } : {}) });
  }
  return out;
}

/** All listed versions of the asset on any chain (for "lives on" of a stock). */
export function familyAllChains(asset: Asset, coins: Coin[]): Coin[] {
  return rwaVersions(asset, coins);
}

/** Human label for who issued a version, read from the coin's name. Display only. */
export function issuerOf(coinName: string): string {
  return parseVersion(coinName).issuer || coinName;
}

/** Issuer named in a token name like "Anthropic - Backpack Securities". */
export function issuerFromTokenName(tokenName: string, assetName: string): string | null {
  const parts = tokenName.split(/\s[-|:]\s|\(|\)/).map((p) => p.trim()).filter(Boolean);
  const other = parts.filter((p) => norm(p) !== norm(assetName) && !containsWords(p, assetName));
  return other.length ? other[0] : null;
}

/** How many CoinGecko coins carry this issuer in their name, as in "Apple (Backpack Securities)". */
export function issuerListings(issuer: string, coins: Coin[]): number {
  const n = norm(issuer);
  if (n.length < 4) return 0;
  return coins.filter((c) => {
    const p = c.name.match(/\(([^)]+)\)/);
    return p ? norm(p[1]) === n : false;
  }).length;
}

export interface SolToken {
  mint: string;
  name: string;
  symbol: string;
}

export type Relation = "name" | "symbol" | "mentions" | "none";

/** Chain, token-standard and wrapper labels: "USDC-ERC20", "SOL-USDC", "Wrapped QRL" are the asset's name with a label on. */
const LABEL_WORDS = new Set(["erc20", "erc", "trc20", "trc", "bep20", "bep", "bsc", "sol", "solana", "spl", "ton", "wormhole", "portal", "wrapped", "bridged"]);

/** A name with chain, standard and wrapper labels taken off; the asset's own words are never taken off. */
export function nameCore(name: string, asset: Asset, tickers: Set<string>): string {
  const own = new Set([...norm(asset.name).split(" "), ...tickers]);
  const words = norm(name.replace(/(erc|trc|bep)[\s-]?20/gi, (_, std: string) => `${std}20`)).split(" ").filter(Boolean);
  return words.filter((w) => own.has(w) || !LABEL_WORDS.has(w)).join(" ");
}

/**
 * Collision rule (M3). A token is a Copy candidate ("name") only when it carries the asset's exact identity:
 *  - its name, with chain or wrapper labels taken off, equals the asset's name or ticker (or a listed version's ticker), or
 *  - its ticker equals the asset's ticker (or name) and its name mentions the asset.
 * A name that only contains the asset's name or ticker as words is "mentions" (Tether Gold, Ethereum Name Service).
 * The same ticker with an unrelated name is "symbol". Neither is ever a Copy.
 */
export function relationTo(t: SolToken, asset: Asset, familySymbols: string[] = []): Relation {
  const tickers = new Set([normSymbol(asset.symbol), ...familySymbols.map(normSymbol)].filter(Boolean));
  const assetName = norm(asset.name);
  const name = norm(t.name);
  const core = name ? nameCore(t.name, asset, tickers) : "";
  if (name && (name === assetName || tickers.has(name.replace(/\s/g, "")))) return "name";
  if (core && (core === assetName || tickers.has(core.replace(/\s/g, "")))) return "name";
  // the same name once digits and letter pairs that pass for letters are read as letters ("S0lana", "SoIana", "Rnonero")
  const sk = name ? skeleton(t.name) : "";
  if (sk.length >= 3 && (sk === skeleton(asset.name) || [...tickers].some((x) => skeleton(x) === sk))) return "name";
  const sym = normSymbol(t.symbol);
  const symCore = t.symbol ? nameCore(t.symbol, asset, tickers).replace(/\s/g, "") : "";
  const symExact = !!sym && (tickers.has(sym) || norm(t.symbol) === assetName || tickers.has(symCore) || symCore === assetName.replace(/\s/g, ""));
  const mentions = !!name && (containsWords(t.name, asset.name) || [...tickers].some((x) => x.length >= 2 && containsWords(t.name, x)));
  if (symExact && mentions) return "name";
  if (mentions) return "mentions";
  if (symExact) return "symbol";
  return "none";
}

export type Classification =
  | { bucket: "real"; verdict: "real"; reasons: Reason[]; member: FamilyMember }
  | { bucket: "other_coin"; verdict: null; reasons: Reason[]; coin: Coin }
  | { bucket: "unsure"; verdict: "unsure"; reasons: Reason[] }
  | { bucket: "copy"; verdict: "copy"; reasons: Reason[] }
  | { bucket: "same_symbol"; verdict: null; reasons: Reason[] }
  | { bucket: "mentions"; verdict: null; reasons: Reason[] }
  | { bucket: "unrelated"; verdict: null; reasons: Reason[] };

export interface ClassifyCtx {
  asset: Asset;
  family: FamilyMember[];
  coinByMint: Map<string, Coin>;
  coins: Coin[];
  jup?: JupInfo | null;
  /** the Jupiter witness was asked and did not answer (failed or timed out) */
  jupDown?: boolean;
  /** receipt ids */
  src: { coins: string; jup?: string };
}

function jupReason(jup: JupInfo | null | undefined): Reason | null {
  if (!jup) return null;
  if (jup.isVerified === true) return { key: "reason.jup_verified", src: jup.receiptId };
  return { key: "reason.jup_not_verified", src: jup.receiptId };
}

/** R3-S10: the same issuer has a different mint CoinGecko maps for this asset: name it, so two rows make sense. */
function pushOtherMapped(reasons: Reason[], issuer: string, mint: string, asset: Asset, family: FamilyMember[], coinsSrc: string) {
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  const other = family.find((f) => f.mint !== mint && norm(f.issuer) === norm(issuer));
  if (other) reasons.push({ key: "reason.issuer_mapped_other", vars: { issuer: other.issuer, asset: asset.name, mint: other.mint.slice(0, 8) }, src: coinsSrc });
}

export function classify(t: SolToken, ctx: ClassifyCtx): Classification {
  const { asset, family, coinByMint, src } = ctx;
  const member = family.find((f) => f.mint === t.mint);
  const jr = jupReason(ctx.jup);
  if (member) {
    const reasons: Reason[] = [
      { key: "reason.cg_maps_mint", vars: { coin: member.coin.name, id: member.coin.id }, src: src.coins },
    ];
    if (!member.self)
      reasons.push(
        member.role === "backed"
          ? { key: "reason.backed_by", vars: { asset: asset.name.toLowerCase(), issuer: member.issuer }, src: src.coins }
          : member.role === "fund"
            ? { key: "reason.fund_holds", vars: { asset: asset.name.toLowerCase(), issuer: member.issuer }, src: src.coins }
            : { key: asset.kind === "rwa" ? "reason.listed_product" : "reason.listed_version", vars: { asset: asset.name, issuer: member.issuer }, src: src.coins },
      );
    if (jr) reasons.push(jr);
    return { bucket: "real", verdict: "real", reasons, member };
  }
  const listed = coinByMint.get(t.mint);
  const rel = relationTo(t, asset, family.map((f) => f.coin.symbol));
  if (listed && rel !== "none") {
    return {
      bucket: "other_coin",
      verdict: null,
      reasons: [{ key: "reason.cg_lists_other", vars: { coin: listed.name, id: listed.id, asset: asset.name }, src: src.coins }],
      coin: listed,
    };
  }
  if (listed || rel === "none") return { bucket: "unrelated", verdict: null, reasons: [] };
  // an issuer's own mint (by address, not by name) is never a Copy, whatever Jupiter says or whether it answered
  const allow = issuerMint(t.mint);
  if (allow) {
    const allowN = issuerListings(allow.issuer, ctx.coins);
    const reasons: Reason[] = [
      allow.rule === "mint"
        ? allowN > 0
          ? { key: "reason.issued_by", vars: { issuer: allow.issuer, n: allowN }, src: src.coins }
          : { key: "reason.issued_by_only", vars: { issuer: allow.issuer } }
        : { key: "reason.issuer_suffix", vars: { issuer: allow.issuer, suffix: allow.suffix, n: allow.matched, of: allow.of }, src: src.coins },
    ];
    const named = issuerFromTokenName(t.name, asset.name);
    const namedN = named ? issuerListings(named, ctx.coins) : 0;
    if (named && namedN > 0 && (allow.rule !== "mint" || named !== allow.issuer)) reasons.push({ key: "reason.issuer_known", vars: { issuer: named, n: namedN }, src: src.coins });
    reasons.push({ key: "reason.not_mapped_yet", vars: { asset: asset.name }, src: src.coins });
    pushOtherMapped(reasons, allow.issuer, t.mint, asset, family, src.coins);
    if (jr) reasons.push(jr);
    else if (ctx.jupDown) reasons.push({ key: "reason.witness_down", src: src.coins });
    return { bucket: "unsure", verdict: "unsure", reasons };
  }
  // it names the asset but is a different product: listed apart, never a Copy, never counted
  if (rel === "mentions")
    return { bucket: "mentions", verdict: null, reasons: [{ key: "reason.mentions", vars: { token: t.name, asset: asset.name }, src: src.coins }] };

  // A token that carries a known issuer's name is never called a Copy on this evidence alone. CoinGecko's map
  // is closed for an asset: a token with the exact name that is not in it stays a Copy even when Jupiter is down.
  const issuer = issuerFromTokenName(t.name, asset.name);
  const issuerN = issuer ? issuerListings(issuer, ctx.coins) : 0;
  if (ctx.jup?.isVerified === true || issuerN > 0) {
    const reasons: Reason[] = [];
    if (issuer && issuerN > 0) reasons.push({ key: "reason.issuer_known", vars: { issuer, n: issuerN }, src: src.coins });
    else if (issuer) reasons.push({ key: "reason.issuer_unknown", vars: { issuer }, src: src.coins });
    reasons.push({ key: "reason.not_mapped_yet", vars: { asset: asset.name }, src: src.coins });
    if (issuer) pushOtherMapped(reasons, issuer, t.mint, asset, family, src.coins);
    if (ctx.jup?.isVerified === true) reasons.push({ key: "reason.jup_verified", src: ctx.jup.receiptId });
    else if (ctx.jupDown) reasons.push({ key: "reason.witness_down", src: src.coins });
    return { bucket: "unsure", verdict: "unsure", reasons };
  }

  if (rel === "symbol") {
    return {
      bucket: "same_symbol",
      verdict: null,
      reasons: [{ key: "reason.same_symbol_other_name", vars: { symbol: t.symbol, name: t.name, asset: asset.name }, src: src.coins }],
    };
  }

  const reasons: Reason[] = [{ key: "reason.uses_name", vars: { name: t.name, symbol: t.symbol, asset: asset.name } }];
  // the name only matches once its tricks are undone (hidden characters, other alphabets, swapped digits, added
  // accents): say which, with the name marked up. Evidence only, never a score.
  // a name spread out with odd spaces ("Q R L") is said as spaced letters, not as hidden characters
  const finds = lookalikeFindings(t, [asset.name, asset.symbol]).filter((f) => !(f.marks.every((m) => m.kind === "odd_space") && spacedLetters(f.text)));
  if (finds.length) for (const f of finds.slice(0, 2)) reasons.push({ key: "reason.lookalike", vars: { text: f.sentence }, look: { field: f.field, text: f.text, marks: f.marks } });
  else if (spacedLetters(t.name) || spacedLetters(t.symbol)) reasons.push({ key: "reason.spaced_letters" });
  if (family.length === 0) reasons.push({ key: "reason.asset_not_on_solana", vars: { asset: asset.name }, src: src.coins });
  else reasons.push({ key: "reason.not_in_family", vars: { asset: asset.name, n: family.length }, src: src.coins });
  reasons.push({ key: "reason.mint_not_in_cg", src: src.coins });
  if (jr) reasons.push(jr);
  return { bucket: "copy", verdict: "copy", reasons: reasons.slice(0, 4) };
}

/** Text guesses for which real asset a token's name points at, best first. */
/**
 * What a pasted token's own name and ticker can link it to: the name, the name with wrapper labels taken off
 * ("Wrapped X", "X (Wormhole)", "X | Ondo Tokenized"), and the ticker. Each is then matched exactly against
 * CoinGecko's names and tickers. A word inside the name is never enough: "Proof of Wojak" (POW) is not PROOF.
 */
export function pastedGuesses(name: string, symbol: string): string[] {
  const out: string[] = [];
  const push = (s: string) => {
    const v = s.trim();
    if (v && !out.some((o) => norm(o) === norm(v))) out.push(v);
  };
  push(name);
  const p = parseVersion(name);
  if (p.marker) push(p.core);
  // "Tether USD - Wormhole", "Tesla | Ondo Tokenized": a part is the name only when every other part is a wrapper label
  const parts = name.split(/\s[-|:•]\s|[|/]|(?<=\S)-(?=\S)/).map((x) => x.trim()).filter(Boolean);
  if (parts.length > 1)
    for (const part of parts) if (parts.every((o) => o === part || isWrapperLabel(o))) push(part);
  push(symbol);
  return out;
}

function isWrapperLabel(s: string): boolean {
  const t = s.replace(/[()]/g, " ").trim();
  // bridge and issuer words, and a chain or the quote side of a pair ("USDC-ERC20", "SOL-USDC")
  return BRIDGE_LABEL.test(t) || WRAP_WORD.test(t) || STOCK_MARK.test(t) || /^(w?sol|solana|spl|erc-?20|bep-?20|trc-?20|bsc|eth|ethereum|token|tokenized)$/i.test(t);
}

export function assetGuessesFromToken(name: string, symbol: string): string[] {
  const out: string[] = [];
  const push = (s: string) => {
    const v = s.trim();
    if (v && !out.some((o) => norm(o) === norm(v))) out.push(v);
  };
  push(name);
  for (const p of name.split(/\s[-|:•]\s|[|(),]/)) push(p);
  // pair-style names ("SOL-USDC", "USDC/SOL"): each side, with SOL last since it is the usual quote side
  const sides = name.split(/[-/]/).map((x) => x.trim()).filter(Boolean);
  if (sides.length > 1) for (const p of [...sides].sort((a, b) => Number(/^w?sol$/i.test(a)) - Number(/^w?sol$/i.test(b)))) push(p);
  const first = name.trim().split(/\s+/)[0] ?? "";
  if (first.length >= 5) push(first);
  push(symbol);
  return out;
}
