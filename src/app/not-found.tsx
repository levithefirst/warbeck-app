import Link from "next/link";
import { Shell } from "@/components/Shell";
import { t } from "@/i18n";
import { defaultDataMode } from "@/lib/config";
import { tryList } from "@/lib/try";

export default function NotFound() {
  const mode = defaultDataMode();
  return (
    <Shell query="" mode={mode} snapshot="" windowTitle="404" chip="none">
      <section className="orv-sq orv-sq-22 relative isolate overflow-hidden bg-surface px-5 py-12 text-center sm:px-10 sm:py-16" data-state="not-found" id="verdict" tabIndex={-1}>
        <span className="orv-outline-word orv-outline-ink pointer-events-none absolute inset-x-0 top-1/2 -z-10 -translate-y-1/2 select-none text-[220px] sm:text-[320px]" aria-hidden="true">
          404
        </span>
        <p className="t-mono-eyebrow">{t("site.nf_eyebrow")}</p>
        <h1 className="t-display-m mt-4">{t("notfound.title")}</h1>
        <p className="t-body-l mx-auto mt-4 max-w-[480px] text-ink-2">{t("notfound.body")}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2" data-try="">
          <span className="sr-only">{t("search.try")}:</span>
          {tryList(mode).map((q) => (
            <Link key={q} href={`/${encodeURIComponent(q)}`} className="inline-flex min-h-10 items-center rounded-full bg-bg px-4 text-[15px] transition-colors duration-150 hover:bg-surface-2">
              {q}
            </Link>
          ))}
        </div>
        <Link className="t-body-s mt-6 inline-flex min-h-11 items-center font-medium underline underline-offset-4" href="/">
          {t("notfound.home")}
        </Link>
      </section>
    </Shell>
  );
}
