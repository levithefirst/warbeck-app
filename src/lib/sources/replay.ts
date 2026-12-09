/**
 * Replay: serves the labelled captures in fixtures/raw/. Default set is the 5 Dec 2026 build-day
 * capture. The 3 Dec 2026 capture (fixtures/raw/round3/) stays selectable as a second snapshot.
 * Replay answers the recorded queries only and says so. Every receipt keeps the original endpoint
 * and the capture time from the fixture's captured_at_wat field.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { GT_BASE, JUP_SEARCH, PUBLIC_CG_BASE } from "../config";
import { WSOL } from "../reserves";
import type { Coin, CoinLinks, JupInfo, Market, Pool, Receipt, ReserveRead, Rwa, TokenInfo, TokenMeta } from "../types";
import { tx24Of } from "./geckoterminal";
import { coinLinksOf, tokenInfoOf, type CgLinks, type GtInfo } from "./live";
import { parseTickers } from "./tickers";
import type { DataSource, Snapshot } from "./types";

export type SnapshotId = "2026-12-03" | "2026-12-05";
export const DEFAULT_SNAPSHOT: SnapshotId = "2026-12-05";

const ROOT = path.join(process.cwd(), "fixtures", "raw");
const FILES = {
  "2026-12-03": {
    qrl: "round3/qrl-capture-2026-12-03.json",
    anthropic: "round3/anthropic-capture-2026-12-03.json",
  },
  "2026-12-05": {
    qrl: "qrl-capture-2026-12-05.json",
    anthropic: "anthropic-capture-2026-12-05.json",
  },
} as const;
const COINS_FILE = "round3/coinslist.slim.json";
/** 3 Dec has no Jupiter read of Backpack ANT; the 5 Dec capture does. Its receipt keeps its own date. */
const BACKPACK_JUP_FILE = "anthropic-capture-2026-12-05.json";
/** Neither capture read Jupiter for the CoinGecko-mapped issuers; this 6 Dec capture did (scripts/capture-jupiter-issuers.mjs). */
const ISSUER_JUP_FILE = "jupiter-issuers-2026-12-06.json";

/**
 * One-asset recordings made with scripts/capture/asset.capture.ts, listed in recordings.json
 * (the newest-capture pointer that scripts/recapture.mjs updates). Each keeps its own capture date.
 */
const RECORDINGS_FILE = "recordings.json";

interface Recording {
  file: string;
  captured_at_wat: string;
  query: string;
  asset_id: string;
  calls: Array<{ method: string; args: unknown[]; result: Json }>;
}

function recordings(): Recording[] {
  const files = (loadFixture(RECORDINGS_FILE) as { files: string[] }).files;
  return files.map((file) => ({ file, ...loadFixture(file) }));
}

const QRL_ID = "quantum-resistant-ledger";
/** Neither capture read CoinGecko tickers; this 6 Dec capture did. Its receipt keeps its own date. */
const TICKERS_FILE = "qrl-tickers-2026-12-06.json";
/** GeckoTerminal token info for the busiest QRL copies, and real QRL's CoinGecko links: recorded 7 Dec 2026, labelled as a later capture. */
const INFO_FILE = "qrl-token-info-2026-12-06.json";
const ANTHROPIC_RWA = "anthropic";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

const g = globalThis as unknown as { __wbFixtures?: Map<string, Json> };
const fileCache = (g.__wbFixtures ??= new Map());

export function loadFixture(rel: string): Json {
  if (!fileCache.has(rel)) fileCache.set(rel, JSON.parse(readFileSync(path.join(ROOT, rel), "utf8")));
  return fileCache.get(rel);
}

/** Fixture times are naive Africa/Lagos (UTC+1, no DST). */
export function watToIso(naive: string): string {
  const trimmed = naive.replace(/\.\d+$/, "");
  return new Date(`${trimmed}+01:00`).toISOString();
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export class ReplaySource implements DataSource {
  mode = "replay" as const;
  private baseSnapshot: Snapshot;
  private qrl: Json;
  private ant: Json;

  constructor(public snapId: SnapshotId = DEFAULT_SNAPSHOT) {
    this.qrl = loadFixture(FILES[snapId].qrl);
    this.ant = loadFixture(FILES[snapId].anthropic);
    this.baseSnapshot = {
      id: snapId,
      capturedAtWat: String(this.qrl.captured_at_wat),
      label: `fixtures/raw/${FILES[snapId].qrl}`,
    };
  }

  private r(id: string, label: string, url: string, file: string, capturedWat: string, extra: Partial<Receipt> = {}): Receipt {
    return {
      id,
      label,
      url,
      fetchedAt: watToIso(capturedWat),
      mode: "replay",
      note: "note.replay_file",
      noteVars: { file: `fixtures/raw/${file}` },
      ...extra,
    };
  }

  private get qrlFile() {
    return FILES[this.snapId].qrl;
  }
  private get antFile() {
    return FILES[this.snapId].anthropic;
  }

  recordedQueries() {
    return ["QRL", "Quantum Resistant Ledger", "Anthropic", ...recordings().map((r) => r.query)];
  }

  isRecordedAsset(assetId: string) {
    return assetId === QRL_ID || assetId === ANTHROPIC_RWA || recordings().some((r) => r.asset_id === assetId);
  }

  /** the recording in use for this check, once its asset is known */
  private rec: Recording | null = null;

  private recFor(assetId: string) {
    // newest wins; a recording of a snapshot asset (QRL, Anthropic) applies to the default set only
    const own = assetId === QRL_ID || assetId === ANTHROPIC_RWA;
    if (own && this.snapId !== DEFAULT_SNAPSHOT) return null;
    return [...recordings()].reverse().find((r) => r.asset_id === assetId) ?? null;
  }

  /** A recorded answer for one method, its receipts relabelled as replay of that file. */
  private recCalls(method: string, rec: Recording | null = this.rec) {
    return (rec?.calls ?? []).filter((c) => c.method === method).map((c) => this.relabel(c.result, rec!));
  }

  private relabel(v: Json, rec: Recording): Json {
    if (!v || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map((x) => this.relabel(x, rec));
    if (typeof v.id === "string" && typeof v.url === "string" && typeof v.fetchedAt === "string" && v.mode)
      // older captures wrote the RPC method after the URL; the URL alone is the endpoint
      return { ...v, url: String(v.url).split(" ")[0], mode: "replay", note: "note.replay_file", noteVars: { file: `fixtures/raw/${rec.file}` } };
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.relabel(x, rec)]));
  }

  get snapshot(): Snapshot {
    if (this.rec) return { id: this.snapId, capturedAtWat: this.rec.captured_at_wat, label: `fixtures/raw/${this.rec.file}` };
    return this.baseSnapshot;
  }

  private allPools(): Pool[] {
    return [...this.qrlPools(), ...this.antPools(), ...this.lookupPools(), ...this.recordedPools()];
  }

  private recordedPools(): Pool[] {
    return recordings().flatMap((r) => this.recCalls("searchPools", r).flatMap((x: Json) => x.pools as Pool[]));
  }

  isRecordedMint(mint: string) {
    if (this.allPools().some((p) => p.baseMint === mint || p.address === mint)) return true;
    if (Object.keys(this.ant.solana_real_issuer_mints ?? {}).includes(mint)) return true;
    if (this.ant.backpack_check?.mint === mint) return true;
    return false;
  }

  async coins() {
    const raw = loadFixture(COINS_FILE) as Coin[];
    const coins = raw.map((c) => ({ id: c.id, symbol: c.symbol, name: c.name, platforms: c.platforms ?? {} }));
    const r3 = loadFixture(FILES["2026-12-03"].qrl);
    return {
      coins,
      receipt: this.r("cg-coins", "src.cg_coins", `${PUBLIC_CG_BASE}/coins/list?include_platform=true`, COINS_FILE, r3.captured_at_wat, {
        note: "note.replay_coins",
        noteVars: { file: `fixtures/raw/${COINS_FILE}`, n: coins.length },
      }),
    };
  }

  async rwas() {
    const rwas = (this.ant.coingecko_rwa_entries ?? []) as Rwa[];
    return { rwas, receipt: this.r("cg-rwas", "src.cg_rwas", `${PUBLIC_CG_BASE}/rwas/list`, this.antFile, this.ant.captured_at_wat) };
  }

  async markets(ids: string[]) {
    const markets: Record<string, Market> = {};
    const receipts: Receipt[] = [];
    const want = new Set(ids);
    const q = this.qrl.coingecko_real_qrl;
    if (q && want.has(q.id)) {
      const url = q.source ?? `${PUBLIC_CG_BASE}/coins/${q.id}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`;
      receipts.push(this.r("cg-markets-qrl", "src.cg_coin", url, this.qrlFile, this.qrl.captured_at_wat));
      markets[q.id] = { id: q.id, rank: num(q.market_cap_rank), price: num(q.price_usd), chg24: num(q.chg24_pct), receiptId: "cg-markets-qrl" };
    }
    const issuers = (this.ant.coingecko_issuer_coins ?? []) as Json[];
    const hit = issuers.filter((c) => want.has(c.id));
    if (hit.length) {
      const url = `${PUBLIC_CG_BASE}/coins/markets?vs_currency=usd&ids=${issuers.map((c) => c.id).join(",")}`;
      receipts.push(this.r("cg-markets-ant", "src.cg_markets", url, this.antFile, this.ant.captured_at_wat));
      for (const c of hit) {
        const m = c.market ?? {};
        markets[c.id] = {
          id: c.id,
          rank: num(m.rank ?? m.market_cap_rank),
          price: num(m.price ?? m.current_price),
          chg24: num(m.chg24 ?? m.price_change_percentage_24h),
          receiptId: "cg-markets-ant",
        };
      }
    }
    for (const rec of recordings())
      for (const got of this.recCalls("markets", rec)) {
        const hits = Object.values(got.markets as Record<string, Market>).filter((m) => want.has(m.id) && !markets[m.id]);
        if (!hits.length) continue;
        for (const m of hits) markets[m.id] = m;
        for (const r of got.receipts as Receipt[]) if (!receipts.some((x) => x.id === r.id)) receipts.push(r);
      }
    return { markets, receipts };
  }

  private mapPool(p: Json, receiptId: string, via: Pool["via"]): Pool {
    const quoteSymbol = p.quote_symbol ?? String(p.pool_name ?? p.name ?? "").split("/")[1]?.trim() ?? "";
    return {
      address: p.pool,
      name: p.pool_name ?? p.name ?? "",
      dex: p.dex ?? "",
      createdAt: p.created ?? null,
      baseMint: p.base_mint,
      baseName: p.base_name ?? "",
      baseSymbol: p.base_symbol ?? "",
      baseCgId: p.base_cg_id ?? null,
      quoteMint: p.quote_mint ?? "",
      quoteSymbol,
      liquidityUsd: num(p.displayed_liquidity_usd ?? p.gt_reserve_usd),
      vol24Usd: num(p.vol24_usd ?? p.gt_vol24_usd),
      priceUsd: num(p.price_usd ?? p.gt_price_usd),
      tx24: tx24Of(p.tx24),
      receiptId,
      via,
    };
  }

  private qrlPools(): Pool[] {
    return (this.qrl.pools ?? []).map((p: Json) => this.mapPool(p, "gt-search-qrl", "search"));
  }
  private antPools(): Pool[] {
    const seen = new Set<string>();
    const out: Pool[] = [];
    for (const p of this.ant.solana_pools ?? []) {
      if (seen.has(p.pool)) continue;
      seen.add(p.pool);
      out.push(this.mapPool(p, "gt-search-ant", "search"));
    }
    return out;
  }
  private lookupPools(): Pool[] {
    const l = this.qrl.address_lookups_of_3_dec_pools;
    if (!l) return [];
    return (l.pools ?? []).map((p: Json) => {
      const fromSearch = (this.qrl.pools ?? []).find((x: Json) => x.base_mint === p.base_mint);
      return this.mapPool(
        {
          ...p,
          pool_name: fromSearch?.pool_name ?? "QRL / SOL",
          base_name: fromSearch?.base_name ?? "Quantum Resistant Ledger",
          base_symbol: fromSearch?.base_symbol ?? "QRL",
          quote_mint: WSOL,
          quote_symbol: "SOL",
        },
        "gt-lookup",
        "address",
      );
    });
  }

  async searchPools(_specs: unknown, assetId: string) {
    const rec = this.recFor(assetId);
    if (rec) {
      this.rec = rec;
      const got = this.recCalls("searchPools", rec)[0];
      if (got) return { ...got, complete: got.complete ?? true };
    }
    if (assetId === QRL_ID) {
      const meta = this.qrl.search_meta;
      const queries = meta ? Object.keys(meta) : ["QRL", "Quantum Resistant Ledger", "Quantum Resistant"];
      const pages = meta ? Object.values(meta as Record<string, unknown[]>).reduce((a, v) => a + v.length, 0) : 9;
      return {
        pools: this.qrlPools(),
        pagesRead: pages,
        complete: true,
        receipts: [
          this.r("gt-search-qrl", "src.gt_search", `${GT_BASE}/search/pools?query=QRL&network=solana&page=1&include=base_token,quote_token,dex`, this.qrlFile, this.qrl.captured_at_wat, {
            note: "note.replay_gt_search",
            noteVars: { file: `fixtures/raw/${this.qrlFile}`, queries: queries.join(", ") },
          }),
        ],
      };
    }
    if (assetId === ANTHROPIC_RWA) {
      const meta = this.ant.search_meta;
      const queries = meta ? Object.keys(meta) : ["Anthropic", "ANTHROPIC", "ANTX", "ANTON", "Claude"];
      const pages = meta ? Object.values(meta as Record<string, unknown[]>).reduce((a, v) => a + v.length, 0) : 10;
      return {
        pools: this.antPools(),
        pagesRead: pages,
        complete: true,
        receipts: [
          this.r("gt-search-ant", "src.gt_search", `${GT_BASE}/search/pools?query=Anthropic&network=solana&page=1&include=base_token,quote_token,dex`, this.antFile, this.ant.captured_at_wat, {
            note: "note.replay_gt_search",
            noteVars: { file: `fixtures/raw/${this.antFile}`, queries: queries.join(", ") },
          }),
        ],
      };
    }
    return { pools: [], receipts: [], pagesRead: 0 };
  }

  async poolsByAddress(addrs: string[], assetId: string) {
    if (assetId !== QRL_ID) return { pools: [], receipts: [] };
    const pools = this.lookupPools().filter((p) => addrs.includes(p.address));
    if (!pools.length) return { pools: [], receipts: [] };
    const l = this.qrl.address_lookups_of_3_dec_pools;
    return {
      pools,
      receipts: [
        this.r("gt-lookup", "src.gt_lookup", `${GT_BASE}/networks/solana/pools/multi/${pools.map((p) => p.address).join(",")}?include=base_token,quote_token,dex`, this.qrlFile, this.qrl.captured_at_wat, {
          note: "note.replay_lookup",
          noteVars: { file: `fixtures/raw/${this.qrlFile}`, when: String(l?.looked_up_at_wat ?? "") },
        }),
      ],
    };
  }

  async resolvePool(address: string) {
    const pool = this.allPools().find((p) => p.address === address);
    return pool ? { pool, receipt: null } : null;
  }

  async tickers(coinId: string) {
    const rec = this.recFor(coinId);
    if (rec) return this.recCalls("tickers", rec)[0] ?? null;
    if (coinId !== QRL_ID) return null;
    const f = loadFixture(TICKERS_FILE);
    return {
      tickers: parseTickers(f.response, "cg-tickers"),
      receipt: this.r("cg-tickers", "src.cg_tickers", f.source, TICKERS_FILE, f.captured_at_wat),
    };
  }

  async resolveDexPair(id: string) {
    const pool = this.allPools().find((p) => p.address.toLowerCase() === id.toLowerCase());
    return pool ? { mint: pool.baseMint, pairAddress: pool.address, receipt: null } : null;
  }

  async tokenPools(mint: string) {
    const pools = this.allPools().filter((p) => p.baseMint === mint);
    const isQrl = this.qrlPools().some((p) => p.baseMint === mint) || this.lookupPools().some((p) => p.baseMint === mint);
    const file = isQrl ? this.qrlFile : this.antFile;
    const at = isQrl ? this.qrl.captured_at_wat : this.ant.captured_at_wat;
    const rid = isQrl ? "gt-search-qrl" : "gt-search-ant";
    return {
      pools,
      receipts: pools.length
        ? [this.r(rid, "src.gt_search", `${GT_BASE}/search/pools?query=${isQrl ? "QRL" : "Anthropic"}&network=solana&page=1&include=base_token,quote_token,dex`, file, at)]
        : [],
    };
  }

  async tokenMeta(mint: string): Promise<{ meta: TokenMeta | null; receipt: Receipt | null }> {
    const p = this.allPools().find((x) => x.baseMint === mint);
    if (p) return { meta: { mint, name: p.baseName, symbol: p.baseSymbol, cgId: p.baseCgId, receiptId: p.receiptId }, receipt: null };
    const bp = this.ant.backpack_check;
    if (bp?.mint === mint) {
      const t = bp.gt_token ?? bp.jupiter;
      return {
        meta: { mint, name: t.name, symbol: t.symbol, cgId: t.coingecko_coin_id ?? null, receiptId: "gt-token" },
        receipt: this.r("gt-token", "src.gt_token", `${GT_BASE}/networks/solana/tokens/${mint}`, this.antFile, this.ant.captured_at_wat),
      };
    }
    return { meta: null, receipt: null };
  }

  async tokenInfo(mints: string[], max: number) {
    const f = loadFixture(INFO_FILE);
    const byMint: Record<string, TokenInfo> = {};
    const receipts: Receipt[] = [];
    Array.from(new Set(mints))
      .slice(0, max)
      .forEach((mint, i) => {
        const a = (f.token_info ?? {})[mint] as GtInfo | undefined;
        if (!a) return;
        const id = `gt-info-${i + 1}`;
        byMint[mint] = tokenInfoOf(mint, a, id);
        receipts.push(
          this.r(id, "src.gt_info", `${GT_BASE}/networks/solana/tokens/${mint}/info`, INFO_FILE, f.captured_at_wat, { note: "note.replay_other_capture_info", noteVars: { file: `fixtures/raw/${INFO_FILE}` } }),
        );
      });
    return { byMint, receipts };
  }

  async coinLinks(id: string): Promise<{ links: CoinLinks; receipt: Receipt } | null> {
    const f = loadFixture(INFO_FILE);
    const c = (f.coin_links ?? {})[id] as (CgLinks & { url: string; captured_at_wat: string }) | undefined;
    if (!c) return null;
    return {
      links: coinLinksOf(id, c, "cg-links"),
      receipt: this.r("cg-links", "src.cg_links", c.url, INFO_FILE, c.captured_at_wat, { note: "note.replay_other_capture_info", noteVars: { file: `fixtures/raw/${INFO_FILE}` } }),
    };
  }

  async jupiter(mints: string[]) {
    const byMint: Record<string, JupInfo> = {};
    const receipts: Receipt[] = [];
    const want = new Set(mints);
    const qj = (this.qrl.jupiter_crosscheck ?? []) as Json[];
    const qHits = qj.filter((j) => want.has(j.mint));
    if (qHits.length) {
      receipts.push(this.r("jup-qrl", "src.jup", `${JUP_SEARCH}?query=QRL`, this.qrlFile, this.qrl.captured_at_wat));
      for (const j of qHits)
        byMint[j.mint] = { mint: j.mint, name: j.name, symbol: j.symbol, isVerified: j.isVerified === true, tags: j.tags ?? [], receiptId: "jup-qrl" };
    }
    // Backpack ANT: read from whichever capture has a Jupiter record, with that capture's own date.
    const bpFile = this.ant.backpack_check?.jupiter ? this.antFile : BACKPACK_JUP_FILE;
    const bpFix = loadFixture(bpFile);
    const bj = bpFix.backpack_check?.jupiter;
    if (bj && want.has(bj.mint)) {
      const sameDay = bpFile === this.antFile;
      receipts.push(
        this.r("jup-bp", "src.jup", `${JUP_SEARCH}?query=${bj.mint}`, bpFile, bpFix.captured_at_wat, sameDay ? {} : { note: "note.replay_other_capture", noteVars: { file: `fixtures/raw/${bpFile}` } }),
      );
      byMint[bj.mint] = { mint: bj.mint, name: bj.name, symbol: bj.symbol, isVerified: bj.isVerified === true, tags: bj.tags ?? [], receiptId: "jup-bp" };
    }
    const ij = loadFixture(ISSUER_JUP_FILE);
    const iHits = ((ij.tokens ?? []) as Json[]).filter((x) => want.has(x.mint) && !byMint[x.mint]);
    if (iHits.length) {
      receipts.push(this.r("jup-issuers", "src.jup", ij.source, ISSUER_JUP_FILE, ij.captured_at_wat, { note: "note.replay_other_capture", noteVars: { file: `fixtures/raw/${ISSUER_JUP_FILE}` } }));
      for (const x of iHits) byMint[x.mint] = { mint: x.mint, name: x.name, symbol: x.symbol, isVerified: x.isVerified === true, tags: x.tags ?? [], receiptId: "jup-issuers" };
    }
    for (const rec of recordings())
      for (const got of this.recCalls("jupiter", rec)) {
        const hits = Object.values(got.byMint as Record<string, JupInfo>).filter((j) => want.has(j.mint) && !byMint[j.mint]);
        if (!hits.length) continue;
        for (const j of hits) byMint[j.mint] = j;
        for (const r of got.receipts as Receipt[]) if (!receipts.some((x) => x.id === r.id)) receipts.push(r);
      }
    return { byMint, receipts };
  }

  async solUsd() {
    const recorded = this.recCalls("solUsd")[0];
    if (recorded) return recorded;
    const p = num(this.qrl.sol_usd_coingecko);
    return {
      price: p,
      receipt: this.r("cg-sol", "src.cg_sol", `${PUBLIC_CG_BASE}/simple/price?ids=solana&vs_currencies=usd`, this.qrlFile, this.qrl.captured_at_wat),
    };
  }

  async reserves(pools: Pool[]) {
    const recorded0 = this.recCalls("reserves")[0];
    if (recorded0) {
      const byPool: Record<string, ReserveRead> = {};
      for (const p of pools) byPool[p.address] = recorded0.byPool[p.address] ?? { status: "not_read", why: "not_in_capture" };
      return { byPool, receipt: recorded0.receipt };
    }
    const byPool: Record<string, ReserveRead> = {};
    const recorded = new Map<string, Json>();
    for (const p of this.qrl.pools ?? []) recorded.set(p.pool, p);
    for (const p of this.qrl.address_lookups_of_3_dec_pools?.pools ?? []) recorded.set(p.pool, p);
    let any = false;
    for (const p of pools) {
      const rec = recorded.get(p.address);
      if (!rec || rec.quote_side_amount === null || rec.quote_side_amount === undefined) {
        byPool[p.address] = { status: "not_read", why: "not_in_capture" };
        continue;
      }
      any = true;
      const vaults = (rec.onchain?.quote_vaults ?? []) as Json[];
      const best = vaults.reduce((a: Json, v: Json) => (!a || v.amount > a.amount ? v : a), null);
      byPool[p.address] = {
        status: "read",
        amount: Number(rec.quote_side_amount),
        quoteSymbol: p.quoteSymbol || "SOL",
        quoteMint: p.quoteMint || WSOL,
        vault: best?.vault ?? null,
        method: best ? "vault" : "curve",
        receiptId: "rpc",
      };
    }
    return {
      byPool,
      receipt: any ? this.r("rpc", "src.rpc", "https://api.mainnet-beta.solana.com", this.qrlFile, this.qrl.captured_at_wat) : null,
    };
  }
}
