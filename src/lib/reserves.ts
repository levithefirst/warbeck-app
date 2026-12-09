/**
 * Quote-side reserves, read straight from the pool over Solana RPC.
 * TypeScript port of fixtures/raw/round3/qrl_capture.py:
 *  - read the pool account;
 *  - find the token account inside it that holds the quote mint (WSOL or USDC): that is the vault;
 *  - for pump.fun bonding curves, SOL sits as lamports in the curve account itself,
 *    so report curve lamports minus about 0.002 SOL rent (same constant as the reference).
 * Known layouts are tried first (cheap); small unknown layouts fall back to testing every
 * 32-byte window, as the reference does. Nothing is guessed: no vault found means "not read".
 */
import bs58 from "bs58";

export const WSOL = "So11111111111111111111111111111111111111112";
export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const PUMP_CURVE_PROGRAM = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
export const PUMPSWAP_PROGRAM = "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA";
export const TOKEN_PROGRAMS = new Set([
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
]);
/** Reference constant from qrl_capture.py: curve lamports minus about 0.002 SOL rent. */
export const CURVE_RENT_LAMPORTS = 2_000_000;
/** Above this size we only try known offsets; the full window scan would cost too many RPC calls. */
export const MAX_SCAN_BYTES = 400;

/** Byte offsets of the two vault pubkeys in layouts we know. Only hints: every hit is checked by mint. */
export const KNOWN_VAULT_OFFSETS: Record<string, number[]> = {
  [PUMPSWAP_PROGRAM]: [139, 171],
  // Raydium AMM v4: base vault, quote vault
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": [336, 368],
  // Raydium CPMM: token_0_vault, token_1_vault
  CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C: [72, 104],
};

export interface RawAccount {
  owner: string;
  lamports: number;
  data: Uint8Array;
}

export interface ParsedTokenAccount {
  owner: string; // program
  mint: string;
  amountUi: number;
  authority?: string;
}

export function decodeAccount(v: { owner: string; lamports: number; data: [string, string] | unknown } | null): RawAccount | null {
  if (!v) return null;
  const d = v.data as [string, string];
  if (!Array.isArray(d) || d[1] !== "base64") return null;
  return { owner: v.owner, lamports: v.lamports, data: new Uint8Array(Buffer.from(d[0], "base64")) };
}

export function parseTokenAccount(v: unknown): ParsedTokenAccount | null {
  const a = v as {
    owner?: string;
    data?: { parsed?: { info?: { mint?: string; owner?: string; tokenAmount?: { uiAmountString?: string; uiAmount?: number } } } };
  } | null;
  if (!a || !a.owner || !TOKEN_PROGRAMS.has(a.owner)) return null;
  const info = a.data?.parsed?.info;
  if (!info?.mint || !info.tokenAmount) return null;
  const ui = info.tokenAmount.uiAmountString != null ? Number(info.tokenAmount.uiAmountString) : Number(info.tokenAmount.uiAmount ?? 0);
  return { owner: a.owner, mint: info.mint, amountUi: Number.isFinite(ui) ? ui : 0, authority: info.owner };
}

function pubkeyAt(data: Uint8Array, off: number): string | null {
  if (off < 0 || off + 32 > data.length) return null;
  return bs58.encode(data.subarray(off, off + 32));
}

/** Candidate vault addresses inside a pool account: known offsets first, else every 32-byte window. */
export function candidateVaults(acc: RawAccount, exclude: Set<string> = new Set()): { hinted: string[]; scan: string[] } {
  const hinted: string[] = [];
  for (const off of KNOWN_VAULT_OFFSETS[acc.owner] ?? []) {
    const k = pubkeyAt(acc.data, off);
    if (k && !exclude.has(k) && !hinted.includes(k)) hinted.push(k);
  }
  const scan: string[] = [];
  if (acc.data.length <= MAX_SCAN_BYTES) {
    const seen = new Set<string>(hinted);
    for (let i = 0; i + 32 <= acc.data.length; i++) {
      const k = bs58.encode(acc.data.subarray(i, i + 32));
      if (!seen.has(k) && !exclude.has(k)) {
        seen.add(k);
        scan.push(k);
      }
    }
  }
  return { hinted, scan };
}

/** The vault is the token account holding the quote mint. If several, take the largest (as the reference). */
export function pickQuoteVault(
  candidates: string[],
  parsed: Map<string, ParsedTokenAccount | null>,
  quoteMint: string,
): { vault: string; amount: number } | null {
  let best: { vault: string; amount: number } | null = null;
  for (const k of candidates) {
    const p = parsed.get(k);
    if (p && p.mint === quoteMint && (!best || p.amountUi > best.amount)) best = { vault: k, amount: p.amountUi };
  }
  return best;
}

export function curveQuoteSide(acc: RawAccount): number {
  return Math.max(0, (acc.lamports - CURVE_RENT_LAMPORTS) / 1e9);
}

export interface PoolToRead {
  address: string;
  quoteMint: string;
  baseMint: string;
}

export type ReadResult =
  | { status: "read"; amount: number; vault: string | null; method: "vault" | "curve" }
  | { status: "not_read"; why: "error" | "layout" | "quote_not_sol_or_usdc" };

/** Minimal RPC surface so the reader can be tested with recorded responses. */
export type GetMultiple = (keys: string[], encoding: "base64" | "jsonParsed") => Promise<(unknown | null)[]>;

async function getMany(keys: string[], encoding: "base64" | "jsonParsed", rpc: GetMultiple): Promise<Map<string, unknown | null>> {
  const out = new Map<string, unknown | null>();
  for (let i = 0; i < keys.length; i += 100) {
    const chunk = keys.slice(i, i + 100);
    const vals = await rpc(chunk, encoding);
    chunk.forEach((k, j) => out.set(k, vals[j] ?? null));
  }
  return out;
}

export async function readQuoteSide(pools: PoolToRead[], rpc: GetMultiple): Promise<Map<string, ReadResult>> {
  const res = new Map<string, ReadResult>();
  const readable = pools.filter((p) => {
    if (p.quoteMint !== WSOL && p.quoteMint !== USDC) {
      res.set(p.address, { status: "not_read", why: "quote_not_sol_or_usdc" });
      return false;
    }
    return true;
  });
  if (!readable.length) return res;

  let rawMap: Map<string, unknown | null>;
  try {
    rawMap = await getMany(readable.map((p) => p.address), "base64", rpc);
  } catch {
    for (const p of readable) res.set(p.address, { status: "not_read", why: "error" });
    return res;
  }

  const accs = new Map<string, RawAccount>();
  const hintFor = new Map<string, string[]>();
  const scanFor = new Map<string, string[]>();
  for (const p of readable) {
    const acc = decodeAccount(rawMap.get(p.address) as never);
    if (!acc) {
      res.set(p.address, { status: "not_read", why: "error" });
      continue;
    }
    accs.set(p.address, acc);
    if (acc.owner === PUMP_CURVE_PROGRAM) {
      if (p.quoteMint === WSOL) res.set(p.address, { status: "read", amount: curveQuoteSide(acc), vault: null, method: "curve" });
      else res.set(p.address, { status: "not_read", why: "layout" });
      continue;
    }
    const exclude = new Set([p.address, p.baseMint, p.quoteMint, acc.owner, WSOL, USDC, ...TOKEN_PROGRAMS]);
    const { hinted, scan } = candidateVaults(acc, exclude);
    hintFor.set(p.address, hinted);
    scanFor.set(p.address, scan);
  }

  const parsedAll = new Map<string, ParsedTokenAccount | null>();
  async function parseKeys(keys: string[]) {
    const need = Array.from(new Set(keys)).filter((k) => !parsedAll.has(k));
    if (!need.length) return;
    const m = await getMany(need, "jsonParsed", rpc);
    for (const [k, v] of m) parsedAll.set(k, parseTokenAccount(v));
  }

  try {
    await parseKeys(Array.from(hintFor.values()).flat());
  } catch {
    /* fall through: pools without a result become "error" below */
  }
  const needScan: string[] = [];
  for (const [addr, hinted] of hintFor) {
    const p = readable.find((x) => x.address === addr)!;
    const hit = pickQuoteVault(hinted, parsedAll, p.quoteMint);
    if (hit) res.set(addr, { status: "read", amount: hit.amount, vault: hit.vault, method: "vault" });
    else if ((scanFor.get(addr) ?? []).length) needScan.push(addr);
    else res.set(addr, { status: "not_read", why: "layout" });
  }
  if (needScan.length) {
    try {
      await parseKeys(needScan.flatMap((a) => scanFor.get(a) ?? []));
    } catch {
      /* handled below */
    }
    for (const addr of needScan) {
      const p = readable.find((x) => x.address === addr)!;
      const hit = pickQuoteVault(scanFor.get(addr) ?? [], parsedAll, p.quoteMint);
      res.set(addr, hit ? { status: "read", amount: hit.amount, vault: hit.vault, method: "vault" } : { status: "not_read", why: "layout" });
    }
  }
  for (const p of readable) if (!res.has(p.address)) res.set(p.address, { status: "not_read", why: "error" });
  return res;
}

/** "Shown vs measured disagree" when displayed liquidity is far from twice the quote side. */
export function shownVsMeasured(liquidityUsd: number | null, quoteUsd: number | null): "ok" | "disagree" | "unknown" {
  if (liquidityUsd == null || quoteUsd == null) return "unknown";
  if (liquidityUsd < 1 && quoteUsd < 1) return "ok"; // both effectively empty
  const expected = quoteUsd * 2;
  if (expected <= 0) return liquidityUsd > 100 ? "disagree" : "ok";
  const ratio = liquidityUsd / expected;
  return ratio > 4 || ratio < 0.25 ? "disagree" : "ok";
}
