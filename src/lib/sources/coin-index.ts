/**
 * The slim coin map bundled with the app (fixtures/index). Used only when CoinGecko's live
 * coin list does not answer, so the verdict header can still paint. Labelled with its date.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Coin, Receipt, Rwa } from "../types";

export const COIN_INDEX_DATE = "2026-12-06";
const FILE = `coin-map-${COIN_INDEX_DATE}.json`;

type Row = [string, string, string, string | null, number | null, string[]];
interface IndexFile {
  captured_at: string;
  source: { coins: string; rwas: string };
  coins: Row[];
  rwas: [string, string, string, string][];
}

export interface CoinIndex {
  coins: Coin[];
  rwas: Rwa[];
  ranks: Record<string, number>;
  capturedAt: string;
  coinsUrl: string;
  rwasUrl: string;
}

// on globalThis: the proxy and every route bundle on the instance read and parse the file once, and share it
const g = globalThis as unknown as { __wbCoinIndex?: CoinIndex; __wbCoinIndexReads?: number };

/** How many times the file was read and parsed on this instance (1 after the first call). */
export function coinIndexReads() {
  return g.__wbCoinIndexReads ?? 0;
}

export function coinIndex(): CoinIndex {
  if (g.__wbCoinIndex) return g.__wbCoinIndex;
  g.__wbCoinIndexReads = (g.__wbCoinIndexReads ?? 0) + 1;
  const d = JSON.parse(readFileSync(path.join(process.cwd(), "fixtures", "index", FILE), "utf8")) as IndexFile;
  const ranks: Record<string, number> = {};
  const coins: Coin[] = d.coins.map(([id, name, symbol, mint, rank, chains]) => {
    if (rank != null) ranks[id] = rank;
    // other chains are known by name only; "listed" stands in for the address the index leaves out
    const platforms: Record<string, string> = Object.fromEntries(chains.map((c) => [c, "listed"]));
    if (mint) platforms.solana = mint;
    return { id, name, symbol, platforms };
  });
  const rwas: Rwa[] = d.rwas.map(([id, name, symbol, asset_type]) => ({ id, name, symbol, asset_type }));
  g.__wbCoinIndex = { coins, rwas, ranks, capturedAt: d.captured_at, coinsUrl: d.source.coins, rwasUrl: d.source.rwas };
  return g.__wbCoinIndex;
}

export function indexReceipt(kind: "coins" | "rwas"): Receipt {
  const ix = coinIndex();
  return {
    id: kind === "coins" ? "cg-coins" : "cg-rwas",
    label: kind === "coins" ? "src.cg_coins" : "src.cg_rwas",
    url: kind === "coins" ? ix.coinsUrl : ix.rwasUrl,
    fetchedAt: ix.capturedAt,
    mode: "live",
    note: "note.coin_index",
    noteVars: { file: `fixtures/index/${FILE}`, n: kind === "coins" ? ix.coins.length : ix.rwas.length },
    index: true,
  };
}
