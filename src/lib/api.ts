/**
 * The JSON shape of /api/verdict: the same shared read the page shows, its sentences already in English
 * next to the keys, and the one payload (count, read time, pages) every surface uses.
 */
import { t } from "@/i18n";
import type { CheckResult } from "./check";
import type { Receipt } from "./types";
import { payloadFrom } from "./payload";

type Rs = Array<{ key: string; vars?: Record<string, string | number> }>;
const say = (xs: Rs | undefined) =>
  (xs ?? []).map((x) => ({ ...x, text: t(x.key, { ...(x.vars ?? {}), ...(x.key.startsWith("reason.borrowed") ? { cg: t(x.key === "reason.borrowed_one" ? "reason.borrowed_link" : "reason.borrowed_links") } : {}) }) }));

export function apiJson(r: CheckResult): Record<string, unknown> {
  const p = payloadFrom(r);
  if (r.kind !== "asset" && r.kind !== "mint") return { ...r, count: null, state: p.state };
  const h = r.headline;
  return {
    ...r,
    complete: p.state === "complete" || p.state === "last_full",
    state: p.state,
    count: p.count,
    atLeast: p.atLeast,
    tally: { copies: p.count ?? p.atLeast, unsure: p.unsure, mentions: p.mentions },
    stamp: p.stamp,
    pagesText: p.pagesText,
    replay: p.replay,
    // a cut-short or failed read has no copy count to show
    counts: p.count == null ? { ...r.counts, copyTokens: null } : r.counts,
    headline: { ...h, text: p.title },
    ...(r.assetHeadline ? { assetHeadline: { ...r.assetHeadline, text: t(r.assetHeadline.key, r.assetHeadline.vars as Record<string, string | number>).replace(/\s+/g, " ") } } : {}),
    hero: say(r.hero as unknown as Rs),
    body: say(r.body as unknown as Rs),
    real: rows(r.real),
    copies: rows(r.copies),
    unsure: rows(r.unsure),
    ...(r.focus ? { focus: { ...r.focus, reasons: say(r.focus.reasons as unknown as Rs) } } : {}),
    truth: r.truth ?? null,
    readAt: r.readAt,
    source: { mode: r.mode, replay: p.replay, snapshot: r.snapshot ?? null, when: p.when },
    receipts: r.receipts.map(publicReceipt),
  };
}

/** A receipt as the public JSON shows it: plain-English label and note, no internal string keys. */
export function publicReceipt(x: Receipt) {
  const { label, note, noteVars, ...rest } = x;
  return { ...rest, label: t(label), ...(note ? { note: t(note, (noteVars ?? {}) as Record<string, string | number>) } : {}) };
}

const rows = <T extends { reasons: unknown }>(xs: T[]) => xs.map((x) => ({ ...x, reasons: say(x.reasons as unknown as Rs) }));
