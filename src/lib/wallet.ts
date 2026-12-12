/**
 * Round 3 R3-M3: "Do I already own a copy?" A pasted wallet address is read, never connected: its token
 * accounts come from public Solana RPC (SPL Token and Token-2022), names and pool prices from
 * GeckoTerminal's tokens/multi, and each holding that carries a famous name goes through the same
 * CoinGecko identity rule as every page. Nothing is signed, sent or burned.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { gtBase, gtHeaders, solanaRpcLabel, solanaRpcUrls, type DataMode } from "./config";
import { fetchJson } from "./http";
import { classify, pastedGuesses, familyOnSolana, indexBySolanaMint, isVersionName, resolveAsset, type Asset, type Reason, type Verdict } from "./match";
import { coinIndex } from "./sources/coin-index";
import type { DataSource } from "./sources/types";
import type { Receipt } from "./types";

export const SYSTEM_PROGRAM = "11111111111111111111111111111111";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const HOLDINGS_CAP = 100;
/** a name counts as famous when CoinGecko lists it as a real-world asset or ranks it in the top 1,000 */
export const FAMOUS_RANK = 1000;
/** The recorded wallet reads: a fixed file under fixtures/raw, so the build traces that folder, not the project. */
const WALLET_FILE = "wallet-2026-12-07.json";
export const WALLET_FIXTURE = `fixtures/raw/${WALLET_FILE}`;

export interface Holding {
  mint: string;
  amount: number;
  program: "spl" | "token-2022";
  /** the whole-unit amount as the chain holds it, and the token's decimals (for a sell quote) */
  raw?: string;
  decimals?: number;
}

export interface TokenFacts {
  name: string;
  symbol: string;
  priceUsd: number | null;
  cgId: string | null;
}

/** The three reads a wallet check makes. Live and replay implement it; tests stand it in. */
export interface WalletReads {
  mode: DataMode;
  /** the program that owns this account; null when there is no account */
  owner(addr: string): Promise<{ owner: string | null; receipt: Receipt }>;
  holdings(addr: string): Promise<{ holdings: Holding[]; receipts: Receipt[] }>;
  tokens(mints: string[]): Promise<{ byMint: Record<string, TokenFacts>; receipts: Receipt[] }>;
  /** optional second price read, one batched call, for rows GeckoTerminal left without a price */
  prices?(mints: string[]): Promise<{ byMint: Record<string, number>; receipt: Receipt | null }>;
}

export const JUP_PRICE = "https://lite-api.jup.ag/price/v3";

export function jupPricesOf(data: Record<string, { usdPrice?: number | null } | null>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [mint, v] of Object.entries(data ?? {})) if (v && typeof v.usdPrice === "number" && Number.isFinite(v.usdPrice)) out[mint] = v.usdPrice;
  return out;
}

export interface WalletRow {
  mint: string;
  name: string;
  symbol: string;
  amount: number;
  valueUsd: number | null;
  verdict: Verdict | null;
  asset: { id: string; name: string; kind?: "coin" | "rwa" } | null;
  /** the real asset's own Solana mint, or null when it is not on Solana */
  realMint: string | null;
  reasons: Reason[];
  /** receipt of the name and price */
  src: string | null;
  /** receipt of the dollar value when it came from the second price read */
  valueSrc?: string;
  /** the held amount in the token's smallest unit, and its decimals (kept for the sell quote) */
  raw?: string;
  decimals?: number;
}

export type WalletResult =
  | { kind: "wallet"; address: string; copies: WalletRow[]; real: WalletRow[]; unsure: WalletRow[]; other: number; unread: number; total: number; capped: boolean; receipts: Receipt[]; mode: DataMode }
  | { kind: "not_wallet"; address: string; owner: string | null; receipts: Receipt[]; mode: DataMode }
  | { kind: "unavailable"; address: string; why: "error" | "not_recorded"; receipts: Receipt[]; mode: DataMode };

const rpcReceipt = (id: string, method: string, fetchedAt: string, mode: DataMode, file?: string): Receipt => ({
  id,
  label: "src.rpc_wallet",
  url: solanaRpcLabel(),
  fetchedAt,
  mode,
  note: file ? "note.replay_file" : "note.rpc_method",
  noteVars: file ? { file } : { method, rpc: solanaRpcLabel() },
});

async function rpc<T>(method: string, params: unknown[]): Promise<{ result: T; fetchedAt: string }> {
  const ask = async (url: string) => {
    const r = await fetchJson<{ result?: T; error?: { message: string } }>(url, { method: "POST", body: { jsonrpc: "2.0", id: 1, method, params }, ttlMs: 60_000, retries: 1 });
    if (r.data.error || r.data.result === undefined) throw new Error(r.data.error?.message ?? "rpc error");
    return { result: r.data.result, fetchedAt: r.fetchedAt };
  };
  const urls = solanaRpcUrls();
  return urls.length > 1 ? Promise.any(urls.map(ask)) : ask(urls[0]);
}

interface ParsedTokenAccount {
  account: { data: { parsed: { info: { mint: string; tokenAmount: { uiAmountString?: string; amount: string; decimals: number } } } } };
}

export function holdingsOf(list: ParsedTokenAccount[], program: Holding["program"]): Holding[] {
  const out: Holding[] = [];
  for (const a of list) {
    const i = a.account?.data?.parsed?.info;
    if (!i) continue;
    const amt = Number(i.tokenAmount.uiAmountString ?? Number(i.tokenAmount.amount) / 10 ** i.tokenAmount.decimals);
    if (amt > 0) out.push({ mint: i.mint, amount: amt, program, raw: i.tokenAmount.amount, decimals: i.tokenAmount.decimals });
  }
  return out;
}

interface GtMultiToken {
  attributes: { address: string; name?: string; symbol?: string; price_usd?: string | null; coingecko_coin_id?: string | null };
}

export function tokensOf(data: GtMultiToken[]): Record<string, TokenFacts> {
  const out: Record<string, TokenFacts> = {};
  for (const t of data) {
    const a = t.attributes;
    const p = a.price_usd == null ? null : Number(a.price_usd);
    out[a.address] = { name: a.name ?? "", symbol: a.symbol ?? "", priceUsd: p != null && Number.isFinite(p) ? p : null, cgId: a.coingecko_coin_id ?? null };
  }
  return out;
}

export class LiveWalletReads implements WalletReads {
  mode = "live" as const;
  async owner(addr: string) {
    const r = await rpc<{ value: { owner: string } | null }>("getAccountInfo", [addr, { encoding: "base64", dataSlice: { offset: 0, length: 0 } }]);
    return { owner: r.result.value?.owner ?? null, receipt: rpcReceipt("rpc-owner", "getAccountInfo", r.fetchedAt, "live") };
  }
  async holdings(addr: string) {
    const [a, b] = await Promise.all(
      [TOKEN_PROGRAM, TOKEN_2022].map((programId) => rpc<{ value: ParsedTokenAccount[] }>("getTokenAccountsByOwner", [addr, { programId }, { encoding: "jsonParsed" }])),
    );
    return {
      holdings: [...holdingsOf(a.result.value, "spl"), ...holdingsOf(b.result.value, "token-2022")],
      receipts: [rpcReceipt("rpc-holdings", "getTokenAccountsByOwner (SPL Token and Token-2022)", a.fetchedAt, "live")],
    };
  }
  async tokens(mints: string[]) {
    const byMint: Record<string, TokenFacts> = {};
    const receipts: Receipt[] = [];
    for (let i = 0; i < mints.length; i += 30) {
      const chunk = mints.slice(i, i + 30);
      const url = `${gtBase()}/networks/solana/tokens/multi/${chunk.join(",")}`;
      try {
        const r = await fetchJson<{ data: GtMultiToken[] }>(url, { ttlMs: 300_000, headers: gtHeaders(), retries: 2 });
        Object.assign(byMint, tokensOf(r.data.data));
        receipts.push({ id: `gt-multi-${i / 30 + 1}`, label: "src.gt_multi", url: url.replace(gtBase(), "https://api.geckoterminal.com/api/v2"), fetchedAt: r.fetchedAt, mode: "live" });
      } catch {
        // names for this batch stay unread: those holdings land in "other tokens", nothing is guessed
      }
    }
    return { byMint, receipts };
  }
  async prices(mints: string[]) {
    const ids = mints.slice(0, 50);
    if (!ids.length) return { byMint: {}, receipt: null };
    const url = `${JUP_PRICE}?ids=${ids.join(",")}`;
    try {
      const r = await fetchJson<Record<string, { usdPrice?: number | null } | null>>(url, { ttlMs: 120_000, retries: 1, timeoutMs: 3_000 });
      return { byMint: jupPricesOf(r.data), receipt: { id: "jup-price", label: "src.jup_price", url, fetchedAt: r.fetchedAt, mode: "live" as const } };
    } catch {
      return { byMint: {}, receipt: null };
    }
  }
}

interface WalletFixture {
  captured_at_wat: string;
  wallets: Record<string, { owner: string | null; token_accounts: { spl: ParsedTokenAccount[]; token2022: ParsedTokenAccount[] }; tokens_multi: GtMultiToken[] }>;
}

export class ReplayWalletReads implements WalletReads {
  mode = "replay" as const;
  private f: WalletFixture | null;
  constructor() {
    try {
      this.f = JSON.parse(readFileSync(path.join(process.cwd(), "fixtures", "raw", WALLET_FILE), "utf8"));
    } catch {
      this.f = null;
    }
  }
  has(addr: string) {
    return !!this.f?.wallets[addr];
  }
  private at() {
    return new Date(`${this.f?.captured_at_wat}+01:00`).toISOString();
  }
  async owner(addr: string) {
    return { owner: this.f?.wallets[addr]?.owner ?? null, receipt: rpcReceipt("rpc-owner", "getAccountInfo", this.at(), "replay", WALLET_FIXTURE) };
  }
  async holdings(addr: string) {
    const w = this.f?.wallets[addr];
    return {
      holdings: w ? [...holdingsOf(w.token_accounts.spl, "spl"), ...holdingsOf(w.token_accounts.token2022, "token-2022")] : [],
      receipts: [rpcReceipt("rpc-holdings", "getTokenAccountsByOwner", this.at(), "replay", WALLET_FIXTURE)],
    };
  }
  async tokens(mints: string[]) {
    const all = Object.values(this.f?.wallets ?? {}).flatMap((w) => w.tokens_multi);
    const byMint = tokensOf(all.filter((t) => mints.includes(t.attributes.address)));
    return {
      byMint,
      receipts: [{ id: "gt-multi-1", label: "src.gt_multi", url: `https://api.geckoterminal.com/api/v2/networks/solana/tokens/multi/${mints.join(",")}`, fetchedAt: this.at(), mode: "replay" as const, note: "note.replay_file", noteVars: { file: WALLET_FIXTURE } }],
    };
  }
}

/** Run a wallet check: identity only, from CoinGecko's map, with Jupiter as the second witness. */
export async function walletCheck(address: string, src: DataSource, reads: WalletReads): Promise<WalletResult> {
  const mode = reads.mode;
  const receipts: Receipt[] = [];
  try {
    if (reads instanceof ReplayWalletReads && !reads.has(address)) return { kind: "unavailable", address, why: "not_recorded", receipts, mode };
    const own = await reads.owner(address);
    receipts.push(own.receipt);
    // a wallet is an account the System Program owns; a mint or a pool is owned by another program
    if (own.owner !== SYSTEM_PROGRAM) return { kind: "not_wallet", address, owner: own.owner, receipts, mode };
    const [{ coins, receipt: coinsR }, { rwas, receipt: rwaR }, h] = await Promise.all([src.coins(), src.rwas(), reads.holdings(address)]);
    receipts.push(coinsR, ...(rwaR ? [rwaR] : []), ...h.receipts);
    const total = h.holdings.length;
    const capped = total > HOLDINGS_CAP;
    const held = h.holdings.slice(0, HOLDINGS_CAP);
    const coinByMint = indexBySolanaMint(coins);
    // "famous" is a cut on CoinGecko's market-cap rank; the bundled coin map ranks every id when a source has none
    const ranks = src.fallbackRanks?.() ?? coinIndex().ranks;
    const tk = await reads.tokens(held.filter((x) => !coinByMint.has(x.mint)).map((x) => x.mint));
    receipts.push(...tk.receipts);
    const multiSrc = tk.receipts[0]?.id ?? null;

    // name each holding; keep only the ones that name a famous asset (or that CoinGecko maps)
    type Pending = { hold: Holding; name: string; symbol: string; price: number | null; asset: Asset | null; mapped: boolean };
    const pend: Pending[] = [];
    let other = 0;
    let unread = 0;
    for (const hold of held) {
      const listed = coinByMint.get(hold.mint);
      const facts = tk.byMint[hold.mint];
      const name = listed?.name ?? facts?.name ?? "";
      const symbol = (listed?.symbol ?? facts?.symbol ?? "").toUpperCase();
      let asset: Asset | null = null;
      // a mapped mint counts when it is famous itself or a listed version of something (cbBTC, USDC.e)
      if (listed && ((ranks[listed.id] ?? Infinity) <= FAMOUS_RANK || isVersionName(listed.name))) asset = { kind: "coin", id: listed.id, name: listed.name, symbol: listed.symbol, platforms: listed.platforms ?? {} };
      else if (!listed && (name || symbol))
        for (const guess of pastedGuesses(name, symbol)) {
          const res = resolveAsset(guess, coins, rwas, ranks, { exactOnly: true });
          if (res && (res.asset.kind === "rwa" || (ranks[res.asset.id] ?? Infinity) <= FAMOUS_RANK)) {
            asset = res.asset;
            break;
          }
        }
      if (!asset) {
        // a holding whose name could not be read is not "not famous": it is unchecked, and said so apart
        if (!listed && !facts) unread++;
        else other++;
        continue;
      }
      pend.push({ hold, name, symbol, price: facts?.priceUsd ?? null, asset, mapped: !!listed });
    }
    // Jupiter as the second witness, once for every named holding
    const jup = pend.length ? await src.jupiter(pend.filter((p) => !p.mapped).map((p) => p.hold.mint)) : { byMint: {}, receipts: [] };
    receipts.push(...jup.receipts);
    const jupDown = pend.some((p) => !p.mapped) && jup.receipts.length === 0;

    const copies: WalletRow[] = [];
    const real: WalletRow[] = [];
    const unsure: WalletRow[] = [];
    for (const p of pend) {
      const asset = p.asset!;
      const family = familyOnSolana(asset, coins);
      const c = p.mapped
        ? { verdict: "real" as Verdict, bucket: "real", reasons: [{ key: "reason.cg_maps_mint", vars: { coin: p.name, id: asset.id }, src: coinsR.id }] as Reason[] }
        : classify({ mint: p.hold.mint, name: p.name, symbol: p.symbol }, { asset, family, coinByMint, coins, jup: jup.byMint[p.hold.mint] ?? null, jupDown, src: { coins: coinsR.id } });
      const row: WalletRow = {
        mint: p.hold.mint,
        name: p.name,
        symbol: p.symbol,
        amount: p.hold.amount,
        valueUsd: p.price != null ? p.price * p.hold.amount : null,
        verdict: c.verdict,
        asset: { id: asset.id, name: asset.name, kind: asset.kind },
        realMint: family.find((f) => f.self)?.mint ?? null,
        reasons: c.reasons,
        src: p.mapped ? coinsR.id : multiSrc,
        raw: p.hold.raw,
        decimals: p.hold.decimals,
      };
      if (c.bucket === "real") real.push(row);
      else if (c.bucket === "copy") copies.push(row);
      else if (c.bucket === "unsure") unsure.push(row);
      else other++;
    }
    // one batched second price read for the copies GeckoTerminal left without a price
    const unpriced = copies.filter((r) => r.valueUsd == null);
    if (unpriced.length && reads.prices) {
      const pr = await reads.prices(unpriced.map((r) => r.mint));
      if (pr.receipt) {
        receipts.push(pr.receipt);
        for (const r of unpriced)
          if (pr.byMint[r.mint] != null) {
            r.valueUsd = pr.byMint[r.mint] * r.amount;
            r.valueSrc = pr.receipt.id;
          }
      }
    }
    const byValue = (a: WalletRow, b: WalletRow) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1);
    return { kind: "wallet", address, copies: copies.sort(byValue), real: real.sort(byValue), unsure: unsure.sort(byValue), other, unread, total, capped, receipts, mode };
  } catch {
    return { kind: "unavailable", address, why: "error", receipts, mode };
  }
}
