"use client";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { t } from "@/i18n";

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

export function ModeToggle({ mode, snapshot }: { mode: "live" | "replay"; snapshot: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  function go(next: "live" | "replay", snap?: string) {
    setCookie("wb_mode", next);
    if (snap) setCookie("wb_snap", snap);
    const sp = new URLSearchParams(params.toString());
    sp.delete("mode");
    sp.delete("snap");
    const qs = sp.toString();
    router.push(`${pathname}${qs ? `?${qs}` : ""}`);
    router.refresh();
  }
  const btn = (active: boolean) =>
    `inline-flex min-h-11 items-center px-4 font-medium ${active ? "bg-ink text-bg" : "bg-surface text-ink"}`;
  return (
    <div className="flex flex-wrap items-center gap-3" data-mode={mode}>
      <span className="text-sm text-muted">{t("footer.mode")}</span>
      <div role="group" aria-label={t("footer.mode")} className="inline-flex overflow-hidden rounded-full ring-1 ring-field">
        <button type="button" aria-pressed={mode === "live"} className={btn(mode === "live")} onClick={() => go("live")} data-mode-btn="live">
          {t("footer.live")}
        </button>
        <button type="button" aria-pressed={mode === "replay"} className={btn(mode === "replay")} onClick={() => go("replay")} data-mode-btn="replay">
          {t("footer.replay")}
        </button>
      </div>
      {mode === "replay" && (
        <label className="inline-flex items-center gap-2 text-sm">
          <span className="text-muted">{t("footer.snapshot")}</span>
          <select
            className="min-h-11 rounded-full bg-surface px-3 ring-1 ring-field"
            value={snapshot}
            onChange={(e) => go("replay", e.target.value)}
            data-snap-select=""
          >
            <option value="2026-12-03">{t("footer.snap_3dec")}</option>
            <option value="2026-12-05">{t("footer.snap_5dec")}</option>
          </select>
        </label>
      )}
    </div>
  );
}

/** Shown when live data is unavailable: one tap switches to the labelled replay. */
export function UseReplayButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="mt-3 orv-btn orv-btn-inverse t-button min-h-11"
      onClick={() => {
        setCookie("wb_mode", "replay");
        router.push("/");
        router.refresh();
      }}
    >
      {t("unavailable.use_replay")}
    </button>
  );
}
