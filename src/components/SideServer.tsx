import type { CheckOk, PoolRow, TokenRow } from "@/lib/check";
import { realSolanaMint } from "@/lib/real-coin";
import { FirstCopy } from "./FirstCopy";
import { SideBySide, type SideCol } from "./SideBySide";

/** Is this answer led by a copy? A pasted copy, or a name whose page lists copies. */
export function copyLed(r: CheckOk): boolean {
  if (r.kind === "mint") return r.focus?.bucket === "copy";
  return r.copies.length > 0 && (r.headline.verdict === "copy" || r.case === "none" || r.case === "own_mint");
}

function busiest(row: TokenRow): PoolRow | null {
  const byVol = [...row.pools].sort((a, b) => (b.vol24Usd ?? 0) - (a.vol24Usd ?? 0));
  return byVol.find((p) => p.reserve.status === "read" && p.quoteUsd != null) ?? byVol[0] ?? null;
}

export function colOf(row: TokenRow): SideCol {
  const p = busiest(row);
  const held = p && p.reserve.status === "read" ? p.quoteUsd : null;
  return {
    mint: row.mint,
    name: row.name,
    symbol: row.symbol,
    shownLiq: p?.liquidityUsd ?? null,
    heldUsd: held,
    firstPoolAt: row.firstPool?.createdAt ?? p?.createdAt ?? null,
    poolSrc: p?.receiptId ?? null,
    heldSrc: held != null && p?.reserve.status === "read" ? p.reserve.receiptId : null,
  };
}

/** The copy the side-by-side compares: the pasted one, else the one with the most money shown. */
export function sideCopyOf(r: CheckOk): TokenRow | null {
  if (r.kind === "mint") return r.focus?.bucket === "copy" ? r.focus : null;
  // prefer a copy whose pool money was read on chain, so "money really in the pool" has a number
  const read = r.copies
    .filter((c) => c.pools.some((p) => p.reserve.status === "read" && p.quoteUsd != null))
    .sort((a, b) => (busiest(b)?.liquidityUsd ?? 0) - (busiest(a)?.liquidityUsd ?? 0))[0];
  return read ?? r.biggest?.row ?? r.copies[0] ?? null;
}

export function sideRealOf(r: CheckOk): SideCol | null {
  if (r.case !== "own_mint") return null;
  const mint = realSolanaMint(r.asset.asset.platforms);
  if (!mint) return null;
  const row = r.real.find((x) => x.mint === mint);
  return row ? colOf(row) : { mint, name: r.asset.asset.name, symbol: r.asset.asset.symbol.toUpperCase(), shownLiq: null, heldUsd: null, firstPoolAt: null, poolSrc: null, heldSrc: null };
}

export function CopyVsReal({ r }: { r: CheckOk }) {
  const copy = sideCopyOf(r);
  if (!copy) return null;
  return <SideBySide copy={colOf(copy)} real={sideRealOf(r)} realName={r.asset.asset.name} />;
}

export function FirstCopyFor({ r }: { r: CheckOk }) {
  return copyLed(r) ? <FirstCopy /> : null;
}
