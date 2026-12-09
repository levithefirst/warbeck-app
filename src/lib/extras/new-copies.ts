/**
 * /new, "Copies born today": the newest Solana pools (GeckoTerminal new_pools) whose token borrows the name or
 * ticker of a famous coin or stock, each with Warbeck's own verdict. The matcher and the verdict are the same
 * ones every other page uses (resolveAsset with exact names only, then classify with Jupiter as second witness).
 *
 * Honest about its reach: GeckoTerminal serves 20 pools a page and only a few pages, and Solana opens far more
 * than that in a day, so this reads the newest NEW_PAGES pages and says how far back they go.
 * No timers: the page is cached on request (revalidate in the route), nothing runs on a schedule.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fetchJson } from "../http";
import { parseGtPools } from "../sources/geckoterminal";
import { coinIndex } from "../sources/coin-index";
import { classify, familyOnSolana, indexBySolanaMint, pastedGuesses, resolveAsset, type Asset, type Reason, type Verdict } from "../match";
import { FAMOUS_RANK } from "../wallet";
import type { DataSource } from "../sources/types";
import type { DataMode } from "../config";
import type { Pool, Receipt } from "../types";

export const NEW_POOLS_BASE = "https://api.geckoterminal.com/api/v2/networks/solana/new_pools";
export const NEW_PAGES = 5;
export const NEW_WINDOW_MS = 24 * 3600_000;
export const NEW_FILE = "gt-new-pools-2026-12-09.json";
export const NEW_FIXTURE = `fixtures/raw/${NEW_FILE}`;

export const newPoolsUrl = (page: number) => `${NEW_POOLS_BASE}?include=base_token,quote_token,dex&page=${page}`;

export interface NewCopyRow {
  pool: Pool;
  asset: { id: string; name: string; kind: "coin" | "rwa" };
  verdict: Verdict;
  reasons: Reason[];
  /** how old the pool was when it was read, in minutes */
  ageMin: number;
}

export type NewCopies =
  | {
      kind: "ok";
      rows: NewCopyRow[];
      /** pools read, how many of them are younger than 24 h, and the age in minutes of the oldest one read */
      read: number;
      within: number;
      oldestMin: number | null;
      /** true when the oldest pool read is still younger than 24 h, so older pools were not reached */
      partial: boolean;
      readAt: string;
      receipts: Receipt[];
      mode: DataMode;
    }
  | { kind: "unavailable"; why: "error" | "replay"; receipts: Receipt[]; mode: DataMode };

interface Page {
  pools: Pool[];
  receipt: Receipt;
}

async function livePages(): Promise<Page[]> {
  const out: Page[] = [];
  for (let n = 1; n <= NEW_PAGES; n++) {
    const url = newPoolsUrl(n);
    try {
      const r = await fetchJson<unknown>(url, { ttlMs: 10 * 60_000, retries: 1, timeoutMs: 10_000 });
      const id = `gt-new-${n}`;
      out.push({ pools: parseGtPools(r.data, id, "search"), receipt: { id, label: "src.gt_new", url, fetchedAt: r.fetchedAt, mode: "live" } });
    } catch {
      break; // keep the pages already read; the page says how far back they reach
    }
  }
  return out;
}

function replayPages(): { pages: Page[]; at: number } {
  const f = JSON.parse(readFileSync(path.join(process.cwd(), NEW_FIXTURE), "utf8")) as { captured_at_wat: string; source: string; response: unknown };
  const at = `${f.captured_at_wat}+01:00`;
  const id = "gt-new-1";
  const pages = [{ pools: parseGtPools(f.response, id, "search"), receipt: { id, label: "src.gt_new", url: f.source, fetchedAt: at, mode: "replay" as const, note: "note.replay_file", noteVars: { file: NEW_FIXTURE } } }];
  return { pages, at: Date.parse(at) };
}

/** The pools born in the last 24 h whose token carries a famous name, with a verdict for each. */
export async function newCopies(src: DataSource, nowIn = Date.now(), pages?: Page[]): Promise<NewCopies> {
  const mode = src.mode;
  let got: Page[];
  let now = nowIn;
  try {
    if (pages) got = pages;
    else if (mode === "replay") {
      // the recorded page is judged at the time it was recorded, not today
      const r = replayPages();
      got = r.pages;
      now = r.at;
    } else got = await livePages();
  } catch {
    return { kind: "unavailable", why: "replay", receipts: [], mode };
  }
  if (!got.length) return { kind: "unavailable", why: "error", receipts: [], mode };
  const receipts: Receipt[] = got.map((p) => p.receipt);
  const all = got.flatMap((p) => p.pools);
  const ageOf = (p: Pool) => (p.createdAt ? Math.max(0, Math.round((now - Date.parse(p.createdAt)) / 60_000)) : null);
  const dated = all.filter((p) => ageOf(p) != null);
  const fresh = dated.filter((p) => (ageOf(p) as number) * 60_000 <= NEW_WINDOW_MS);
  const oldestMin = dated.length ? Math.max(...dated.map((p) => ageOf(p) as number)) : null;
  const partial = oldestMin != null && oldestMin * 60_000 < NEW_WINDOW_MS;

  const idx = coinIndex();
  let coins = idx.coins;
  let rwas = idx.rwas;
  let coinsR: Receipt | null = null;
  try {
    const c = await src.coins();
    coins = c.coins;
    coinsR = c.receipt;
    rwas = (await src.rwas()).rwas;
  } catch {
    /* the bundled coin map stands in */
  }
  const coinsSrc = coinsR?.id ?? "cg-coins";
  if (coinsR) receipts.push(coinsR);
  const ranks = src.fallbackRanks?.() ?? idx.ranks;
  const coinByMint = indexBySolanaMint(coins);

  // one pool per token (a token can open several pools); the first, newest, one is kept
  const seen = new Set<string>();
  type Hit = { pool: Pool; asset: Asset };
  const hits: Hit[] = [];
  for (const pool of fresh) {
    if (seen.has(pool.baseMint)) continue;
    seen.add(pool.baseMint);
    for (const guess of pastedGuesses(pool.baseName, pool.baseSymbol)) {
      const res = resolveAsset(guess, coins, rwas, ranks, { exactOnly: true });
      if (res && (res.asset.kind === "rwa" || (ranks[res.asset.id] ?? Infinity) <= FAMOUS_RANK)) {
        hits.push({ pool, asset: res.asset });
        break;
      }
    }
  }
  const unlisted = hits.filter((h) => !coinByMint.has(h.pool.baseMint)).map((h) => h.pool.baseMint);
  const jup = unlisted.length ? await src.jupiter(unlisted) : { byMint: {}, receipts: [] as Receipt[] };
  receipts.push(...jup.receipts);
  const jupDown = unlisted.length > 0 && jup.receipts.length === 0;

  const rows: NewCopyRow[] = [];
  for (const h of hits) {
    const c = classify(
      { mint: h.pool.baseMint, name: h.pool.baseName, symbol: h.pool.baseSymbol.toUpperCase() },
      { asset: h.asset, family: familyOnSolana(h.asset, coins), coinByMint, coins, jup: jup.byMint[h.pool.baseMint] ?? null, jupDown, src: { coins: coinsSrc } },
    );
    // the same buckets the wallet check keeps: a verdict, or nothing to say
    if (!c.verdict) continue;
    rows.push({ pool: h.pool, asset: { id: h.asset.id, name: h.asset.name, kind: h.asset.kind }, verdict: c.verdict, reasons: c.reasons, ageMin: ageOf(h.pool) as number });
  }
  // newest first
  rows.sort((a, b) => a.ageMin - b.ageMin);
  return { kind: "ok", rows, read: all.length, within: fresh.length, oldestMin, partial, readAt: new Date(now).toISOString(), receipts, mode };
}
