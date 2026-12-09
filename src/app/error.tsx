"use client";
import { Shell } from "@/components/Shell";
import { UseReplayButton } from "@/components/ModeToggle";
import { t } from "@/i18n";

/** Server or render error: keep header, search and credit on screen, never a blank page. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <Shell query="" mode="live" snapshot="" chip="none">
      <section className="rounded-[22px] border-2 border-dashed border-unsure bg-unsure-tint p-5 sm:p-6" data-state="error" id="verdict" tabIndex={-1}>
        <h1 className="t-title-l">{t("error.title")}</h1>
        <p className="mt-2">{t("error.body")}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" onClick={() => retry()} className="orv-btn orv-btn-secondary t-button min-h-11">
            {t("error.retry")}
          </button>
          <UseReplayButton />
        </div>
      </section>
    </Shell>
  );
}
