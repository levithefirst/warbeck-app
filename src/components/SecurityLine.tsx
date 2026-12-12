import { t } from "@/i18n";
import type { TokenRow } from "@/lib/check";
import { Src } from "./ui";

/** "Pool 3 days old" from a first pool's open time; hours under a day, minutes under an hour. */
export function poolAge(createdAt: string | null | undefined, now = Date.now()): { unit: "min" | "hours" | "days"; n: number } | null {
  const at = createdAt ? Date.parse(createdAt) : NaN;
  if (!Number.isFinite(at)) return null;
  const min = Math.max(0, Math.round((now - at) / 60_000));
  if (min < 60) return { unit: "min", n: min };
  if (min < 48 * 60) return { unit: "hours", n: Math.floor(min / 60) };
  return { unit: "days", n: Math.floor(min / 1440) };
}

/**
 * One compact line on a copy card: who holds it, who can still change it, how old its pool is.
 * Each item only with its data, each linked to the read it came from. Facts, not a rating.
 */
export function SecurityLine({ row, now }: { row: Pick<TokenRow, "security" | "firstPool">; now?: number }) {
  const s = row.security;
  const age = poolAge(row.firstPool?.createdAt, now);
  const items: React.ReactNode[] = [];
  if (s?.top10Pct != null)
    items.push(
      <span key="top10" data-security="top10">
        <Src id={s.src}>{t("security.top10", { pct: s.top10Pct >= 99.95 ? "100" : s.top10Pct < 10 ? s.top10Pct.toFixed(1) : String(Math.round(s.top10Pct)) })}</Src>
      </span>,
    );
  if (s?.mintAuthority)
    items.push(
      <span key="mint" data-security="mint">
        <Src id={s.src}>{t(s.mintAuthority === "revoked" ? "security.mint_renounced" : "security.mint_active")}</Src>
      </span>,
    );
  if (s?.freezeAuthority)
    items.push(
      <span key="freeze" data-security="freeze">
        <Src id={s.src}>{t(s.freezeAuthority === "revoked" ? "security.freeze_none" : "security.freeze_active")}</Src>
      </span>,
    );
  if (age && row.firstPool)
    items.push(
      <span key="age" data-security="age">
        <Src id={row.firstPool.receiptId}>{age.unit === "min" ? t("security.pool_min", { n: age.n }) : age.unit === "hours" ? t("security.pool_hours", { n: age.n }) : t("security.pool_days", { n: age.n })}</Src>
      </span>,
    );
  if (!items.length) return null;
  return (
    <p className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-sm" data-security-line="">
      {items.map((x, i) => (
        <span key={i}>
          {i > 0 && <span aria-hidden="true" className="text-muted">· </span>}
          {x}
        </span>
      ))}
    </p>
  );
}
