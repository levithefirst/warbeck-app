import { isValidElement, type ReactNode } from "react";
import { missingVar, parts, plural, t, type Key } from "@/i18n";
import type { Verdict, Reason } from "@/lib/match";

/**
 * A figure with its source. Every number on screen goes through this (or SrcLink).
 * data-src names the receipt in the drawer; tests fail if a digit renders outside one.
 */
export function Src({ id, children, className = "" }: { id: string; children: ReactNode; className?: string }) {
  const label = textOf(children).trim();
  return (
    <a href={`#r-${id}`} data-src={id} className={`src tabular ${className}`} aria-label={label ? `${label}, ${t("src.open")}` : t("src.open")}>
      {children}
    </a>
  );
}

/**
 * A figure inside a summary (or another control): tied to its receipt by data-src, but not a link itself,
 * because a link inside a summary is a control inside a control. The receipt stays one tap away in the drawer.
 */
export function SrcText({ id, children }: { id: string; children: ReactNode }) {
  return (
    <span data-src-text={id} className="tabular">
      {children}
    </span>
  );
}

/** A figure or identifier whose source is an external page (Solscan, CoinGecko). */
export function SrcLink({ href, children, className = "", label }: { href: string; children: ReactNode; className?: string; label?: string }) {
  return (
    <a href={href} data-src-url={href} target="_blank" rel="noopener noreferrer" className={`src tabular ${className}`} aria-label={label}>
      {children}
    </a>
  );
}

/** The plain text of a node, for labels. */
export function textOf(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: ReactNode }).children);
  return "";
}

/** The number inside a value that may be a linked node (<Src>12</Src>). */
function numOf(node: ReactNode): number {
  if (typeof node === "number") return node;
  if (typeof node === "string") return Number(node.replace(/[^0-9.]/g, ""));
  if (Array.isArray(node)) return numOf(node.find((x) => numOf(x) === numOf(x)));
  if (isValidElement(node)) return numOf((node.props as { children?: ReactNode }).children);
  return NaN;
}


/** Render a dictionary template, putting nodes into its {placeholders}. */
export function T({ k, v = {} }: { k: Key | string; v?: Record<string, ReactNode> }) {
  return (
    <>
      {parts(k).map((p, i) =>
        "text" in p ? (
          <span key={i}>{p.text}</span>
        ) : "plural" in p ? (
          <span key={i}>{plural(numOf(v[p.plural]), p.one, p.other)}</span>
        ) : (
          <span key={i}>{v[p.var] ?? missingVar(String(k), p.var)}</span>
        ),
      )}
    </>
  );
}

function Icon({ verdict }: { verdict: Verdict }) {
  const common = { className: "orv-draw", width: 16, height: 16, viewBox: "0 0 16 16", "aria-hidden": true as const, fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  if (verdict === "real")
    return (
      <svg {...common}>
        <path pathLength={1} d="M3 8.5l3.2 3L13 4.5" />
      </svg>
    );
  if (verdict === "copy")
    return (
      <svg {...common}>
        <path pathLength={1} d="M4 4l8 8M12 4l-8 8" />
      </svg>
    );
  return (
    <svg {...common}>
      <path pathLength={1} d="M6 6.2a2 2 0 113 1.7c-.7.4-1 .8-1 1.6" />
      <circle cx="8" cy="12" r=".6" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Real = solid blue with a tick. Copy = solid vermilion with a cross. Not sure = dashed grey-violet with a question mark. */
export function Badge({ verdict, size = "md", label }: { verdict: Verdict; size?: "md" | "lg"; label?: string }) {
  const base = size === "lg" ? "text-lg px-3.5 py-1.5 gap-2" : "text-sm px-2.5 py-0.5 gap-1.5";
  const style =
    verdict === "real"
      ? "bg-real-tint text-real border-2 border-real"
      : verdict === "copy"
        ? "bg-copy-tint text-copy border-2 border-copy"
        : "bg-unsure-tint text-unsure border-2 border-dashed border-unsure";
  return (
    <span className={`orv-badge inline-flex items-center rounded-full font-semibold ${base} ${style}`} data-verdict={verdict}>
      <Icon verdict={verdict} />
      <span>{label ?? t(`verdict.${verdict}`)}</span>
    </span>
  );
}

export function Reasons({ reasons, render }: { reasons: Reason[]; render: (r: Reason) => ReactNode }) {
  // "Jupiter did not answer" is said once at the top of the page, never on every row
  const shown = reasons.filter((r) => r.key !== "reason.witness_down");
  if (!shown.length) return null;
  return (
    <ul className="mt-2 space-y-1.5 text-[0.95rem]" data-reasons="">
      {shown.map((r, i) => (
        <li key={i} className="flex gap-2">
          <span aria-hidden="true" className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-muted" />
          <span>{render(r)}</span>
        </li>
      ))}
    </ul>
  );
}

export const CG_URL = "https://www.coingecko.com/en/api";
export const GT_URL = "https://www.geckoterminal.com";
const ext = "inline-flex min-h-11 items-center underline";

/** CoinGecko attribution, per brand.coingecko.com/resources/attribution-guide: linked text, near the data. */
export function Credit({ short = false }: { short?: boolean }) {
  const cg = (
    <a className={ext} href={short ? "https://www.coingecko.com/" : CG_URL} target="_blank" rel="noopener" data-credit="coingecko">
      {short ? t("credit.cg") : t("credit.cg_api")}
    </a>
  );
  const gt = (
    <a className={ext} href={GT_URL} target="_blank" rel="noopener" data-credit="geckoterminal">
      {t("credit.gt")}
    </a>
  );
  return <T k={short ? "credit.short" : "footer.data_by"} v={{ cg, gt }} />;
}

export type GlossWord = "mint" | "pool" | "reserves";

/** A word that explains itself on tap: a native popover, no script. The explanations render once per page. */
export function Term({ w, children }: { w: GlossWord; children?: ReactNode }) {
  return (
    <button type="button" popoverTarget={`gloss-${w}`} className="cursor-help underline decoration-dotted underline-offset-2" data-term={w}>
      {children ?? t(`gloss.${w}`)}
    </button>
  );
}

/** The three explanations behind every Term on the page, once each. */
export function GlossaryPopovers() {
  return (
    <>
      {(["mint", "pool", "reserves"] as const).map((w) => (
        <div key={w} id={`gloss-${w}`} popover="auto" className="m-auto max-w-xs rounded-[12px] bg-surface p-3 text-sm shadow-[0_12px_32px_-12px_rgba(0,0,0,0.25)] ring-1 ring-line" data-gloss={w}>
          <p className="font-semibold">{t(`gloss.${w}`)}</p>
          <p className="mt-1">{t(`gloss.${w}_body`)}</p>
        </div>
      ))}
    </>
  );
}
