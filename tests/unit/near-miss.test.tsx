import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { CheckView } from "@/components/CheckView";
import { Window } from "@/components/site/Window";
import { resolveTarget, type CheckResult } from "@/lib/check";
import { LiveSource } from "@/lib/sources/live";
import { tabTitle } from "@/lib/tab-title";

const doc = (html: string) => new JSDOM(html).window.document;

async function final(q: string): Promise<CheckResult> {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", () => new Promise(() => {}));
  const p = resolveTarget(new LiveSource(), q);
  await vi.advanceTimersByTimeAsync(10_000);
  const t = await p;
  if (t.key !== null) throw new Error(`${q} resolved to ${t.key}`);
  return t.final;
}

/** Final brief items 10 and 14: typos get a one-tap suggestion, 0x text is named, no template chrome on a miss. */
describe("near misses and the 404", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  for (const q of ["Tesls", "tsl", "tesla-motors", "tesla motors"])
    it(`/${q}: the heading asks "Did you mean Tesla" and links to it`, async () => {
      const d = doc(renderToStaticMarkup(<CheckView r={await final(q)} />));
      const h1 = d.querySelector("h1")!;
      expect(h1.textContent).toMatch(/^Did you mean Tesla( \(TSLA\))?\?$/);
      expect(h1.querySelector("a[data-didyoumean-top]")?.getAttribute("href")).toMatch(/tesla|TSLA/i);
    });

  it("/0x1234 says plainly that it is not a Solana address", async () => {
    const r = await final("0x1234");
    const d = doc(renderToStaticMarkup(<CheckView r={r} />));
    expect(d.querySelector("h1")!.textContent).toBe("That's not a Solana address");
    expect(d.body.textContent).toContain("A Solana address is 32 to 44 letters and numbers.");
  });

  it("the result frame has no traffic-light dots, and chip none shows no Live read pill", () => {
    const d = doc(renderToStaticMarkup(<Window title="404" mode="live" chip="none">x</Window>));
    expect(d.querySelector("[data-window-chip]")).toBeNull();
    expect(d.body.innerHTML).not.toMatch(/FF5F57|FEBC2E|28C840/);
  });

  it("the tab title for a pasted pump.fun link is a short mint, never the link in capitals", () => {
    const link = "https://pump.fun/coin/BgerVbrKMELEkMRr27tEhANoKHTkqkt6TpHkzpWepump";
    expect(tabTitle(link, null)).toBe("Bger…pump: is it the real one?");
    expect(tabTitle(link, null)).not.toMatch(/HTTPS/);
    expect(tabTitle(link, { title: "Proof of Wojak doesn't copy any famous name", verdict: null, resolved: true })).toBe("Proof of Wojak doesn't copy any famous name");
    expect(tabTitle("qrl", null)).toBe("QRL: is it really on Solana?");
  });
});
