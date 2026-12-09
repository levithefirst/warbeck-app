import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView, VerdictHeader } from "@/components/CheckView";
import { check, type CheckOk } from "@/lib/check";
import { t } from "@/i18n";
import { en } from "@/i18n/en";

const doc = (el: React.ReactElement) => new JSDOM(renderToStaticMarkup(el)).window.document;

describe("R13: plain words for shown vs real liquidity", () => {
  it("the first screen has no pool jargon", async () => {
    for (const q of ["QRL", "Anthropic", "USDC"]) {
      const r = (await check(q, { mode: "replay" })) as CheckOk;
      const text = doc(<VerdictHeader h={r} />).body.textContent!.toLowerCase();
      for (const w of ["quote-side", "quote side", "vault", "pumpswap"]) expect(text, `${q}: ${w}`).not.toContain(w);
    }
  });

  it("the reserves card says what the pool holds in a sentence, linked to its receipt", async () => {
    const r = (await check("QRL", { mode: "replay" })) as CheckOk;
    const d = doc(<CheckView r={r} />);
    const card = d.querySelector("[data-held]")!;
    expect(card).not.toBeNull();
    const p = card.querySelector("p")!;
    expect(p.textContent).toMatch(/The pool holds [0-9.,]+ (SOL|USDC) on the side you would be paid in\./);
    const ids = new Set(Array.from<Element>(d.querySelectorAll("[data-receipt]")).map((e) => e.getAttribute("data-receipt")));
    const rpc = Array.from<Element>(p.querySelectorAll("[data-src]")).map((e) => e.getAttribute("data-src"));
    expect(rpc.some((id) => id?.startsWith("rpc") || id?.includes("reserve"))).toBe(true);
    for (const id of rpc) expect(ids.has(id)).toBe(true);
    // vault ids stay in the receipts drawer, not on the cards
    expect(Array.from<Element>(d.querySelectorAll("[data-pool]")).some((e) => /vault [1-9A-HJ-NP-Za-km-z]{8}/.test(e.textContent ?? ""))).toBe(false);
  });

  it("the explainer does not assume one pool type, and three words explain themselves on tap (round 3 M6.11)", async () => {
    expect(t("pool.why_double_body").toLowerCase()).not.toContain("pumpswap");
    const d = doc(<CheckView r={(await check("QRL", { mode: "replay" })) as CheckOk} />);
    expect(d.querySelector("[data-glossary]")).toBeNull();
    const terms = Array.from<Element>(d.querySelectorAll("[data-gloss]")).map((e) => e.getAttribute("data-gloss"));
    expect(terms).toEqual(["mint", "pool", "reserves"]);
    // each popover has a word on the page that opens it
    for (const w of terms) expect(d.querySelector(`button[data-term="${w}"][popovertarget="gloss-${w}"]`), w!).not.toBeNull();
    // short enough to read on tap: at most three short sentences
    for (const w of terms) {
      expect(t(`gloss.${w}_body`).split(/[.!?]\s/).length).toBeLessThanOrEqual(3);
      expect(t(`gloss.${w}_body`).length).toBeLessThan(100);
    }
  });

  it("copy speaks in the first person singular", () => {
    const plural = Object.entries(en).filter(([, v]) => /\b(we|our|us)\b/i.test(v));
    expect(plural).toEqual([]);
  });
});
