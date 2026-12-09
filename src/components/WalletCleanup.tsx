import { t } from "@/i18n";
import { usd } from "@/lib/format";
import type { Cleanup, CleanupRow } from "@/lib/extras/cleanup";
import { QUOTE_CAP } from "@/lib/extras/cleanup";
import { Mint } from "./CheckView";
import { Src, SrcLink, T } from "./ui";

/** The line at the top of a wallet page: "You hold 3 copies. They claim $412 but would sell for about $3." */
export function CleanupSummary({ c, holdSrc, claimSrc }: { c: Cleanup; holdSrc: string; claimSrc: string }) {
  const s = c.summary;
  const sellSrc = c.receipts[0]?.id ?? holdSrc;
  return (
    <div className="mt-3 space-y-1" data-cleanup-summary="">
      <p className="text-lg font-medium leading-snug">
        {s.counted > 0 ? (
          <T k="cleanup.summary" v={{ n: s.copies, count: <Src id={holdSrc}>{s.copies}</Src>, claimed: <Src id={claimSrc}>{usd(s.claimedUsd)}</Src>, sell: <Src id={sellSrc}>{usd(s.sellUsd)}</Src> }} />
        ) : (
          <T k="cleanup.summary_none" v={{ n: s.copies, count: <Src id={holdSrc}>{s.copies}</Src> }} />
        )}
      </p>
      {s.counted > 0 && s.unpriced > 0 && (
        <p className="text-sm text-muted" data-cleanup-unpriced="">
          <T k="cleanup.unpriced" v={{ n: s.unpriced }} />
        </p>
      )}
      {s.copies > QUOTE_CAP && (
        <p className="text-sm text-muted" data-cleanup-capped="">
          <T k="cleanup.capped" v={{ cap: QUOTE_CAP, n: s.copies - s.checked }} />
        </p>
      )}
      <p className="text-sm text-muted">{t("cleanup.note")}</p>
    </div>
  );
}

function SellLine({ row }: { row: CleanupRow }) {
  const s = row.sell;
  if (s.status === "quoted") {
    return (
      <p data-cleanup-sell="quoted">
        <T k="cleanup.sells" v={{ usd: <Src id={s.receipt.id}>{usd(s.usd)}</Src> }} />
      </p>
    );
  }
  if (s.status === "no_route") {
    return (
      <p data-cleanup-sell="no_route">
        <a href={`#r-${s.receipt.id}`} data-src={s.receipt.id} className="src">
          {t("cleanup.sells_none")}
        </a>
      </p>
    );
  }
  return (
    <p className="text-muted" data-cleanup-sell="not_read">
      {t(s.why === "replay" ? "cleanup.sells_replay" : s.why === "no_amount" ? "cleanup.sells_no_amount" : "cleanup.sells_error")}
    </p>
  );
}

/** Under one copy: what it claims, what selling it would get, and the real asset to get instead. */
export function CleanupPanel({ row }: { row: CleanupRow }) {
  const real = row.real;
  return (
    <div className="mt-3 space-y-2 rounded-[12px] bg-bg p-3 text-sm" data-cleanup={row.mint}>
      <p data-cleanup-claims="">
        {row.claimedUsd != null && row.claimedSrc ? <T k="cleanup.claims" v={{ usd: <Src id={row.claimedSrc}>{usd(row.claimedUsd)}</Src> }} /> : t("cleanup.claims_none")}
      </p>
      <SellLine row={row} />
      {real && (
        <div data-cleanup-real={real.id}>
          <p className="font-semibold">{t("cleanup.instead", { asset: real.name })}</p>
          <p>
            <SrcLink href={real.cgUrl} className="inline-flex min-h-11 items-center">
              {t("cleanup.cg_page", { asset: real.name })}
            </SrcLink>
          </p>
          <p>{real.mint ? <T k="cleanup.real_mint" v={{ mint: <Mint mint={real.mint} n={12} /> }} /> : t("cleanup.real_not_on_solana", { asset: real.name })}</p>
        </div>
      )}
    </div>
  );
}
