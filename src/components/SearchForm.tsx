"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { t } from "@/i18n";
import { holdNavigation, isOffline, lastQuery, rememberQuery } from "./Offline";
import { LINK_MAX } from "@/lib/limits";

const SEEN = "wb_seen";
/** A recorded copy of QRL, so "paste a mint" works live and in replay. */
const EXAMPLE_MINT = "FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx";
/** A recorded USDC buy and Backpack's ANT mint (a Not sure): both open as the recorded replay. */
const EXAMPLE_TX = "/tx/34mgmnneb4x5ZswW4dREg1xaxZmWowHjqYAg8KW2QFFw4w5cbSPM9irf7G2zzDgHmJZpjKGrNzZACd4jbygmjEoW?mode=replay";
const EXAMPLE_UNSURE = "/ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe?mode=replay";
const CHIP = "t-body-s inline-flex min-h-10 shrink-0 items-center whitespace-nowrap rounded-full bg-surface px-3.5 sm:px-4 text-ink transition-colors duration-150 hover:bg-surface-2 sm:min-h-9";

/** Plain names go to a share-friendly /<ticker> path; mints and links go to /?q=. Works without JS too. */
export function SearchForm({ initial, tryList, variant = "compact" }: { initial: string; tryList: string[]; variant?: "hero" | "compact" }) {
  const hero = variant === "hero";
  const router = useRouter();
  // the box keeps what the person typed, capitals included
  const [value, setValue] = useState(() => initial || lastQuery());
  const [chips, setChips] = useState(false);
  const [pending, start] = useTransition();
  const box = useRef<HTMLInputElement>(null);
  // first visit: offer a few things to try under the box, once
  const [first, setFirst] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    try {
      if (!localStorage.getItem(SEEN)) {
        localStorage.setItem(SEEN, "1");
        setFirst(true);
        setChips(true);
      }
    } catch {
      /* storage off: no first-visit chips */
    }
  }, []);
  // "/" anywhere on the page puts the cursor in the box, unless the person is already typing somewhere
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      box.current?.focus();
      box.current?.select();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const items = first ? [...tryList.filter((q) => q === "QRL" || q === "TSLA"), ...(tryList.includes("TSLA") ? [] : tryList.slice(1, 2))] : tryList;
  function go(v: string) {
    const simple = /^[\p{L}\p{N} .&'-]{1,40}$/u.test(v) && !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(v);
    const href = simple ? `/${encodeURIComponent(v)}` : `/?q=${encodeURIComponent(v)}`;
    rememberQuery(v);
    // offline: keep the last result on screen and run this search when the network is back
    if (isOffline()) return holdNavigation(href);
    start(() => router.push(href));
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    const v = value.trim();
    if (!v) {
      setChips(true);
      box.current?.focus();
      return;
    }
    setChips(false);
    go(v);
  }
  return (
    <form
      action="/"
      method="get"
      onSubmit={submit}
      role="search"
      data-ready={ready ? "" : undefined}
      className={
        hero
          ? "relative"
          : // in the page flow at every width: a bar fixed to the bottom of a phone covered the identity line, the
            // source line and the busiest copy on first view (final brief items 7, 14 and 17)
            "relative"
      }
      data-variant={variant}
    >
      <label htmlFor="q" className="sr-only">
        {t("search.label")}
      </label>
      <div
        className={`mx-auto flex items-center gap-1 rounded-full border border-field bg-surface p-1 pl-5 focus-within:border-primary ${hero ? "h-14 max-w-[640px]" : "h-12 max-w-[956px]"}`}
      >
        <input
          ref={box}
          id="q"
          name="q"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t("search.placeholder")}
          maxLength={LINK_MAX}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          aria-keyshortcuts="/"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
        />
        {ready && !focused && !value && (
          <kbd aria-hidden="true" className="mr-2 hidden h-6 min-w-6 items-center justify-center rounded-[6px] border border-line bg-bg px-1.5 font-mono text-[12px] text-muted [@media(pointer:fine)]:sm:inline-flex" data-kbd="">
            /
          </kbd>
        )}
        <button type="submit" className={`orv-btn orv-btn-primary t-button shrink-0 disabled:opacity-70 ${hero ? "!h-12 !px-6" : "!h-10"}`} disabled={pending} aria-busy={pending}>
          <span className="orv-sweep" aria-hidden="true" />
          {pending ? "…" : t("search.button")}
        </button>
      </div>
      {hero && (
        // wraps cleanly at any width: no chip is ever cut off at the edge. Phones get short labels.
        <div className="mx-auto mt-3 flex max-w-[720px] flex-wrap items-center justify-center gap-x-2 gap-y-1.5" data-samples="" role="group" aria-label={t("search.try")}>
          <span className="t-caption text-muted max-[809px]:hidden">{t("search.try")}:</span>
          {["QRL", "TSLA"].map((q) => (
            <a key={q} className={CHIP} href={`/${q.toLowerCase()}`} data-chip={q}>
              {q}
            </a>
          ))}
          <a className={CHIP} href={`/?q=${EXAMPLE_MINT}`} data-chip="mint">
            <span className="min-[810px]:hidden">{t("search.try_mint_short")}</span>
            <span className="max-[809px]:hidden">{t("search.try_mint")}</span>
          </a>
          <a className={CHIP} href={EXAMPLE_TX} data-chip="tx">
            <span className="min-[810px]:hidden">{t("search.try_tx_short")}</span>
            <span className="max-[809px]:hidden">{t("search.try_tx")}</span>
          </a>
          <a className={CHIP} href={EXAMPLE_UNSURE} data-chip="unsure">
            <span className="min-[810px]:hidden">{t("search.try_unsure_short")}</span>
            <span className="max-[809px]:hidden">{t("search.try_unsure")}</span>
          </a>
        </div>
      )}
      {chips && !hero && (
        <div className={`mx-auto mt-3 flex flex-wrap items-center gap-2 ${hero ? "max-w-[640px] justify-center" : "max-w-[956px]"}`} data-try="">
          <span className="t-caption text-muted">{t("search.try")}:</span>
          {items.map((q) => (
            <button
              key={q}
              type="button"
              className="t-body-s inline-flex min-h-11 items-center rounded-full bg-surface px-4 text-ink transition-colors duration-150 hover:bg-surface-2 sm:min-h-9"
              data-chip={q}
              onClick={() => {
                setValue(q);
                setChips(false);
                go(q);
              }}
            >
              {q}
            </button>
          ))}
          {first && (
            <button
              type="button"
              className="t-body-s inline-flex min-h-11 items-center rounded-full bg-surface px-4 text-ink transition-colors duration-150 hover:bg-surface-2 sm:min-h-9"
              data-chip="mint"
              onClick={() => {
                setValue(EXAMPLE_MINT);
                setChips(false);
                go(EXAMPLE_MINT);
              }}
            >
              {t("search.try_mint")}
            </button>
          )}
          {first && (
            <a className="t-body-s inline-flex min-h-11 items-center rounded-full bg-surface px-4 text-ink transition-colors duration-150 hover:bg-surface-2 sm:min-h-9" href="/paste" data-chip="paste">
              {t("search.try_paste")}
            </a>
          )}
        </div>
      )}
    </form>
  );
}
