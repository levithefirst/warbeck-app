import { t } from "@/i18n";
import type { CheckOk } from "@/lib/check";
import { jupSwapUrl } from "@/lib/jupiter-quote";
import { endsOf, poisonMatch, realSolanaMint } from "@/lib/real-coin";
import { parseInput } from "@/lib/input";
import { CopyMint } from "./CopyMint";
import { JupOutput } from "./JupOutput";
import { SrcLink } from "./ui";

/** The real coin to show on a Copy answer: only when CoinGecko maps a Solana mint for the asset itself. */
export function realCardOf(r: CheckOk): { name: string; symbol: string; mint: string } | null {
  const copyLed = r.kind === "mint" ? r.focus?.bucket === "copy" : r.copies.length > 0;
  if (!copyLed || r.case !== "own_mint") return null;
  const mint = realSolanaMint(r.asset.asset.platforms);
  if (!mint || (r.kind === "mint" && r.focus?.mint === mint)) return null;
  return { name: r.asset.asset.name, symbol: r.asset.asset.symbol.toUpperCase(), mint };
}

export function BoldEnds({ mint }: { mint: string }) {
  const e = endsOf(mint);
  return (
    <span className="font-mono break-all" data-bold-ends="">
      <b className="text-ink">{e.head}</b>
      <span className="text-muted">{e.middle}</span>
      <b className="text-ink">{e.tail}</b>
    </span>
  );
}

/** "The real X on Solana": full address, copy, Solscan, Jupiter, and the read-only quote line. */
export function RealCard({ r }: { r: CheckOk }) {
  const c = realCardOf(r);
  if (!c) return null;
  return (
    <section aria-labelledby="realcard-title" className="space-y-3 orv-sq orv-sq-22 orv-tile-solid orv-tile-real p-5 sm:p-6" data-realcard={c.mint}>
      <h2 id="realcard-title" className="text-xl font-medium tracking-[-0.02em]">
        {t("real.card_heading", { name: c.name })}
      </h2>
      <p className="text-sm">{t("real.card_line", { name: c.name })}</p>
      <p className="text-base sm:text-lg">
        <SrcLink href={`https://solscan.io/token/${c.mint}`} label={`${c.mint} ${t("mint.on_solscan")}`}>
          <BoldEnds mint={c.mint} />
        </SrcLink>
      </p>
      <div className="flex flex-wrap gap-2">
        <CopyMint mint={c.mint} />
        <a className="inline-flex min-h-11 items-center rounded-full bg-surface px-4 text-sm font-medium ring-1 ring-line" href={`https://solscan.io/token/${c.mint}`} target="_blank" rel="noopener noreferrer" data-realcard-solscan="">
          {t("real.card_solscan")}
        </a>
        <a className="inline-flex min-h-11 items-center rounded-full bg-surface px-4 text-sm font-medium ring-1 ring-line" href={jupSwapUrl(c.mint)} target="_blank" rel="noopener noreferrer" data-jupiter={c.mint}>
          {t("real.card_jupiter")}
        </a>
      </div>
      <JupOutput mint={c.mint} />
      <p className="text-sm text-muted">{t("real.card_note")}</p>
    </section>
  );
}

/** The pasted address, when it starts and ends like a listed coin's real mint but is not it. */
export function poisonOfQuery(query: string) {
  const p = parseInput(query);
  return p.kind === "address" ? poisonMatch(p.address) : null;
}

export function PoisonAlert({ query }: { query: string }) {
  const hit = poisonOfQuery(query);
  if (!hit) return null;
  const p = parseInput(query) as { address: string };
  const e = endsOf(p.address);
  return (
    <section role="alert" className="space-y-2 orv-sq orv-sq-22 orv-tile-solid orv-tile-copy p-5 sm:p-6" data-poison={hit.realMint}>
      <h2 className="text-xl font-medium tracking-[-0.02em]">{t("poison.heading", { name: hit.coin.name })}</h2>
      <p>{t("poison.body", { head: e.head, tail: e.tail, name: hit.coin.name })}</p>
      <p className="text-sm">{t("poison.pasted")}</p>
      <p>
        <SrcLink href={`https://solscan.io/token/${p.address}`} label={`${p.address} ${t("mint.on_solscan")}`}>
          <BoldEnds mint={p.address} />
        </SrcLink>
      </p>
      <p className="text-sm">{t("poison.real", { name: hit.coin.name })}</p>
      <p>
        <SrcLink href={`https://www.coingecko.com/en/coins/${hit.coin.id}`} label={`${hit.realMint} on CoinGecko`}>
          <BoldEnds mint={hit.realMint} />
        </SrcLink>
      </p>
    </section>
  );
}
