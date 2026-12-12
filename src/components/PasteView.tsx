import { Suspense } from "react";
import { t } from "@/i18n";
import type { DataMode } from "@/lib/config";
import { fullHref, PASTE_MAX, PASTE_TEXT_MAX, type Found } from "@/lib/extract";
import { payloadFrom } from "@/lib/payload";
import { startCheck } from "@/lib/snapshot";
import type { SnapshotId } from "@/lib/sources/replay";
import { Badge } from "./ui";

/** Each found item waits at most this long; past it the row says so and links to the full page. */
const ITEM_MS = 12_000;

async function Item({ f, mode, snapshot }: { f: Found; mode: DataMode; snapshot: SnapshotId }) {
  const job = startCheck(f.q, { mode, snapshot });
  const r = await Promise.race([job.full.catch(() => null), new Promise<null>((res) => setTimeout(() => res(null), ITEM_MS))]);
  const p = r ? payloadFrom(r) : null;
  const href = fullHref(f);
  return (
    <div className="space-y-1" data-paste-state={r ? r.kind : "slow"} data-verdict={p?.verdict ?? ""}>
      <div className="flex flex-wrap items-center gap-2">
        {p?.verdict ? <Badge verdict={p.verdict} /> : <span className="rounded-full bg-surface-2 px-3 py-1 text-sm">{t(r ? "paste.no_answer" : "paste.slow")}</span>}
      </div>
      {p && (
        <p>
          <a className="underline underline-offset-4" href={href}>
            {p.title}
          </a>
        </p>
      )}
      <a className="inline-flex min-h-11 items-center text-sm underline" href={href}>
        {t("paste.open")}
      </a>
    </div>
  );
}

function Row({ f, mode, snapshot }: { f: Found; mode: DataMode; snapshot: SnapshotId }) {
  return (
    <li className="orv-sq orv-sq-18 bg-surface p-4" data-paste-item={f.q} data-paste-kind={f.kind}>
      <p className="mb-2 break-all font-mono text-sm text-muted">{f.label}</p>
      <Suspense fallback={<p className="text-sm text-muted">{t("paste.checking")}</p>}>
        <Item f={f} mode={mode} snapshot={snapshot} />
      </Suspense>
    </li>
  );
}

export function PasteForm({ text }: { text: string }) {
  return (
    <form action="/paste" method="get" className="space-y-3" data-paste-form="">
      <label htmlFor="paste-text" className="block font-semibold">
        {t("paste.label")}
      </label>
      {/* the same field as the search box: surface, field border, primary border on focus, the button inside */}
      <div className="flex flex-col gap-1 rounded-[28px] border border-field bg-surface p-1 focus-within:border-primary" data-paste-field="">
        <textarea
          id="paste-text"
          name="text"
          defaultValue={text}
          maxLength={PASTE_TEXT_MAX}
          rows={5}
          className="block min-h-[140px] w-full resize-y bg-transparent px-4 pt-3 text-base text-ink outline-none placeholder:text-muted"
          placeholder={t("paste.placeholder")}
        />
        <div className="flex justify-end">
          <button type="submit" className="orv-btn orv-btn-primary t-button !h-11">
            <span className="orv-sweep" aria-hidden="true" />
            {t("paste.button")}
          </button>
        </div>
      </div>
    </form>
  );
}

/** A whole post or message: every ticker, mint and link in it, each with its own answer. */
export function PasteView({ text, items, more, mode, snapshot }: { text: string; items: Found[]; more: number; mode: DataMode; snapshot: SnapshotId }) {
  return (
    <div className="space-y-5" data-kind="paste">
      <section className="space-y-3 orv-sq orv-sq-22 bg-surface p-5 sm:p-6" id="verdict" tabIndex={-1}>
        <h1 className="text-2xl font-medium tracking-[-0.04em] sm:text-3xl">{t("paste.heading")}</h1>
        <p className="text-sm text-muted">{t("paste.line")}</p>
        <PasteForm text={text} />
      </section>
      {text && !items.length && (
        <p className="orv-sq orv-sq-18 bg-surface p-4" role="status" data-paste-none="">
          {t("paste.none")}
        </p>
      )}
      {items.length > 0 && (
        <section aria-labelledby="paste-found" className="space-y-3">
          <h2 id="paste-found" className="text-xl font-medium tracking-[-0.02em]">
            {t("paste.found", { n: items.length })}
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {items.map((f) => (
              <Row key={f.q} f={f} mode={mode} snapshot={snapshot} />
            ))}
          </ul>
          {more > 0 && <p className="text-sm text-muted" data-paste-more="">{t("paste.more", { n: more, max: PASTE_MAX })}</p>}
        </section>
      )}
    </div>
  );
}
