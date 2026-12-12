/**
 * The mint account on chain, as plain facts: which token program, decimals, mint and freeze authority,
 * and Token-2022 extensions. No score. Reusable by any view.
 */
import { rpcGetMultiple } from "./sources/live";
import { solanaRpcLabel } from "./config";

export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export interface Ext {
  extension: string;
  state?: Record<string, unknown>;
}

export interface MintFacts {
  mint: string;
  program: "spl" | "token-2022" | "other";
  decimals: number | null;
  mintAuthority: "set" | "revoked";
  freezeAuthority: "set" | "revoked";
  extensions: Ext[];
  /** the RPC host read, for the receipt */
  rpc: string;
  fetchedAt: string;
}

/** One plain line per extension that changes what a holder can do. Keys are i18n keys under ext.* */
export interface ExtLine {
  key: string;
  vars?: Record<string, string | number>;
}

interface RawAccount {
  owner?: string;
  data?: { parsed?: { type?: string; info?: { decimals?: number; mintAuthority?: string | null; freezeAuthority?: string | null; extensions?: Ext[] } } };
}

export function parseMintAccount(mint: string, acc: unknown, fetchedAt = new Date().toISOString(), rpc = solanaRpcLabel()): MintFacts | null {
  const a = acc as RawAccount | null;
  const p = a?.data?.parsed;
  if (!a || !p || p.type !== "mint" || !p.info) return null;
  return {
    mint,
    program: a.owner === TOKEN_2022 ? "token-2022" : a.owner === TOKEN_PROGRAM ? "spl" : "other",
    decimals: typeof p.info.decimals === "number" ? p.info.decimals : null,
    mintAuthority: p.info.mintAuthority ? "set" : "revoked",
    freezeAuthority: p.info.freezeAuthority ? "set" : "revoked",
    extensions: Array.isArray(p.info.extensions) ? p.info.extensions : [],
    rpc,
    fetchedAt,
  };
}

/** Reads one mint account (two public RPCs race, first answer wins). Null when it is not a mint or no RPC answered. */
export async function readMintFacts(mint: string): Promise<MintFacts | null> {
  try {
    const [acc] = await rpcGetMultiple()([mint], "jsonParsed");
    return parseMintAccount(mint, acc);
  } catch {
    return null;
  }
}

/** What the chain holds at an address: no account, an account that is not a token mint, a mint, or no answer. */
export async function mintAccountState(addr: string): Promise<"missing" | "not_mint" | "mint" | "error"> {
  try {
    const [acc] = await rpcGetMultiple()([addr], "jsonParsed");
    if (!acc) return "missing";
    return parseMintAccount(addr, acc) ? "mint" : "not_mint";
  } catch {
    return "error";
  }
}

const has = (s: Record<string, unknown> | undefined, k: string) => s != null && s[k] != null && s[k] !== "";

/**
 * The Token-2022 extensions that change what a holder can do, as plain facts. Metadata, pointers and
 * close authority are left out: they do not touch your tokens.
 */
export function extensionLines(f: Pick<MintFacts, "program" | "extensions">): ExtLine[] {
  if (f.program !== "token-2022") return [];
  const out: ExtLine[] = [];
  for (const e of f.extensions) {
    const s = e.state;
    switch (e.extension) {
      case "permanentDelegate":
        if (has(s, "delegate")) out.push({ key: "ext.permanent_delegate" });
        break;
      case "transferFeeConfig": {
        const bps = Number((s?.newerTransferFee as Record<string, unknown> | undefined)?.transferFeeBasisPoints ?? 0);
        if (bps > 0) out.push({ key: "ext.transfer_fee", vars: { pct: String(bps / 100) } });
        else if (has(s, "transferFeeConfigAuthority")) out.push({ key: "ext.transfer_fee_zero" });
        break;
      }
      case "transferHook":
        if (has(s, "programId")) out.push({ key: "ext.transfer_hook" });
        break;
      case "pausableConfig":
      case "pausable":
        out.push({ key: "ext.pausable" });
        break;
      case "nonTransferable":
        out.push({ key: "ext.non_transferable" });
        break;
      case "defaultAccountState":
        if (String(s?.accountState ?? "").toLowerCase() === "frozen") out.push({ key: "ext.default_frozen" });
        break;
    }
  }
  return out;
}

/** The one-line summary when no extension above applies. */
export function programLine(f: Pick<MintFacts, "program" | "extensions">): ExtLine {
  if (f.program === "spl") return { key: "ext.classic" };
  if (f.program === "token-2022") return extensionLines(f).length ? { key: "ext.t22_has", vars: { n: extensionLines(f).length } } : { key: "ext.t22_none" };
  return { key: "ext.other_program" };
}
