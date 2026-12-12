/**
 * Round 3 R3-M4: "Did I buy the real one?" A pasted transaction signature is read over Solana RPC
 * (getTransaction, jsonParsed). The buyer is the fee payer; the token whose balance went up for the
 * buyer is what was bought, and the usual mint verdict follows. Read-only: nothing is signed or sent.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { DEFAULT_RPC, solanaRpcLabel, solanaRpcUrls, type DataMode } from "./config";
import { fetchJson } from "./http";
import type { CheckResult } from "./check";
import type { Receipt } from "./types";
import type { SnapshotId } from "./sources/replay";

const WSOL = "So11111111111111111111111111111111111111112";
/** recorded getTransaction answers, keyed by signature, for replay and tests */
export const TX_FIXTURE = "fixtures/raw/tx-2026-12-07.json";

interface TokenBalance {
  mint: string;
  owner?: string;
  uiTokenAmount: { uiAmountString?: string; amount: string; decimals: number };
}

export interface RawTx {
  blockTime?: number | null;
  meta: { err: unknown; preTokenBalances?: TokenBalance[] | null; postTokenBalances?: TokenBalance[] | null } | null;
  transaction: { message: { accountKeys: Array<{ pubkey: string } | string> } };
}

export interface TxMove {
  mint: string;
  amount: number;
}

export interface TxFacts {
  signature: string;
  payer: string;
  failed: boolean;
  /** the token whose balance went up most for the buyer; wrapped SOL is never "bought" here */
  bought: TxMove | null;
  /** what went down for the buyer */
  paid: TxMove[];
  blockTime: number | null;
}

const amountOf = (b: TokenBalance) => Number(b.uiTokenAmount.uiAmountString ?? Number(b.uiTokenAmount.amount) / 10 ** b.uiTokenAmount.decimals) || 0;

/** Token balance changes for the fee payer: positive is what it received, negative is what it paid. */
export function factsOf(signature: string, t: RawTx): TxFacts {
  const k0 = t.transaction.message.accountKeys[0];
  const payer = typeof k0 === "string" ? k0 : k0.pubkey;
  const failed = !!t.meta?.err;
  const delta = new Map<string, number>();
  for (const [list, sign] of [
    [t.meta?.preTokenBalances ?? [], -1],
    [t.meta?.postTokenBalances ?? [], 1],
  ] as const)
    for (const b of list) if (b.owner === payer) delta.set(b.mint, (delta.get(b.mint) ?? 0) + sign * amountOf(b));
  const moves = [...delta.entries()].map(([mint, amount]) => ({ mint, amount })).filter((m) => Math.abs(m.amount) > 0);
  const ups = moves.filter((m) => m.amount > 0 && m.mint !== WSOL).sort((a, b) => b.amount - a.amount);
  return {
    signature,
    payer,
    failed,
    bought: failed ? null : ups[0] ?? null,
    paid: moves.filter((m) => m.amount < 0).map((m) => ({ mint: m.mint, amount: -m.amount })),
    blockTime: t.blockTime ?? null,
  };
}

export type TxRead = { facts: TxFacts; receipt: Receipt } | { facts: null; receipt: Receipt | null; why: "not_found" | "error" | "not_recorded" | "pruned" };

const rpcBody = (sig: string, version: number) => ({
  jsonrpc: "2.0",
  id: 1,
  method: "getTransaction",
  params: [sig, { encoding: "jsonParsed", maxSupportedTransactionVersion: version, commitment: "confirmed" }],
});

/** RPC error -32015 names the version it needs; newer (v1) transactions are refused at version 0. */
export function versionAsked(message: string): number | null {
  const m = /"maxSupportedTransactionVersion":\s*(\d+)/.exec(message);
  return m ? Number(m[1]) : null;
}

function recorded(): Record<string, { result: RawTx | null; captured_at_wat: string }> {
  try {
    return JSON.parse(readFileSync(path.join(process.cwd(), TX_FIXTURE), "utf8")).transactions ?? {};
  } catch {
    return {};
  }
}

export function recordedSignatures(): string[] {
  return Object.keys(recorded());
}

/** Read one transaction: live over public RPC, or from the recorded file in replay. */
export async function readTx(sig: string, mode: DataMode): Promise<TxRead> {
  if (mode === "replay") {
    const hit = recorded()[sig];
    if (!hit) return { facts: null, receipt: null, why: "not_recorded" };
    const receipt: Receipt = {
      id: "rpc-tx",
      label: "src.rpc_tx",
      url: `https://solscan.io/tx/${sig}`,
      fetchedAt: new Date(`${hit.captured_at_wat}+01:00`).toISOString(),
      mode: "replay",
      note: "note.replay_file",
      noteVars: { file: TX_FIXTURE },
    };
    return hit.result ? { facts: factsOf(sig, hit.result), receipt } : { facts: null, receipt, why: "not_found" };
  }
  const ask = async (url: string, version = 0): Promise<{ tx: RawTx | null; fetchedAt: string }> => {
    const r = await fetchJson<{ result?: RawTx | null; error?: { message: string } }>(url, { method: "POST", body: rpcBody(sig, version), ttlMs: 3_600_000, retries: 1 });
    if (r.data.error) {
      const v = versionAsked(r.data.error.message);
      if (v !== null && v > version && v <= 1) return ask(url, v);
      throw new Error(r.data.error.message);
    }
    return { tx: r.data.result ?? null, fetchedAt: r.fetchedAt };
  };
  // A pruned node answers null for an older transaction, and it is often the fastest: the first answer
  // that holds the transaction wins; "not found" needs every RPC to say null; nulls plus errors is "pruned".
  // the default public RPC keeps full history, so it is always asked too
  const urls = [...new Set([...solanaRpcUrls(), DEFAULT_RPC])];
  const settled = await firstFound(urls.map((u) => ask(u)));
  if (settled.found) {
    const receipt: Receipt = {
      id: "rpc-tx",
      label: "src.rpc_tx",
      url: `https://solscan.io/tx/${sig}`,
      fetchedAt: settled.found.fetchedAt,
      mode: "live",
      note: "note.rpc_method",
      noteVars: { method: "getTransaction", rpc: solanaRpcLabel() },
    };
    return { facts: factsOf(sig, settled.found.tx!), receipt };
  }
  if (settled.nulls && !settled.errors) return { facts: null, receipt: null, why: "not_found" };
  return { facts: null, receipt: null, why: settled.nulls ? "pruned" : "error" };
}

/** Resolve on the first answer that holds a transaction; otherwise count the nulls and the failures. */
export function firstFound<T extends { tx: unknown }>(asks: Promise<T>[]): Promise<{ found: T | null; nulls: number; errors: number }> {
  return new Promise((resolve) => {
    let nulls = 0;
    let errors = 0;
    let left = asks.length;
    if (!left) resolve({ found: null, nulls, errors });
    const done = () => --left === 0 && resolve({ found: null, nulls, errors });
    for (const a of asks)
      a.then(
        (r) => (r.tx ? resolve({ found: r, nulls, errors }) : (nulls++, done())),
        () => (errors++, done()),
      );
  });
}

export type TxOpts = { mode: DataMode; snapshot?: SnapshotId };

export interface TxResult {
  signature: string;
  read: TxRead;
  /** the usual verdict for the mint it bought; null when nothing was bought */
  verdict: CheckResult | null;
}

/** Read the transaction, then run the bought mint through the same shared read every page uses. */
export async function txCheck(sig: string, opts: TxOpts, verdictFor: (mint: string) => Promise<CheckResult>): Promise<TxResult> {
  const read = await readTx(sig, opts.mode);
  const bought = read.facts?.bought;
  const verdict = bought ? await verdictFor(bought.mint).catch(() => null) : null;
  return { signature: sig, read, verdict };
}

/** The bought token's name as the verdict read it (the pasted mint's own row), else a short mint. */
export function boughtName(r: TxResult): string {
  const v = r.verdict;
  const mint = r.read.facts?.bought?.mint ?? "";
  if (v && (v.kind === "mint" || v.kind === "asset") && v.focus?.name) return v.focus.name;
  return mint.slice(0, 8);
}
