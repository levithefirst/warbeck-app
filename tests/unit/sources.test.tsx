import { describe, expect, it } from "vitest";
import { DEMO_QUERIES, renderReplay } from "./render";

/**
 * Every number on screen must have a source: a receipt in the drawer (data-src) or a direct
 * source link (data-src-url, e.g. Solscan). The receipts drawer itself is the source list.
 */
function unsourcedFigures(doc: Document): string[] {
  const bad: string[] = [];
  const receipts = new Set(Array.from(doc.querySelectorAll("[data-receipt]")).map((e) => e.getAttribute("data-receipt")));
  const walker = doc.createTreeWalker(doc.body, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent ?? "";
    // "24h" is a label for a time window, not a figure
    if (!/\d/.test(text.replace(/\b24h\b/g, ""))) continue;
    let el = n.parentElement;
    let ok = false;
    while (el) {
      if (el.id === "receipts") ok = true;
      // a figure inside a summary is plain text tied to its receipt (data-src-text), not a link
      const id = el.getAttribute("data-src") ?? el.getAttribute("data-src-text");
      if (id) {
        if (!receipts.has(id)) bad.push(`receipt "${id}" missing for "${text.trim()}"`);
        ok = true;
      }
      if (el.hasAttribute("data-src-url")) ok = true;
      if (ok) break;
      el = el.parentElement;
    }
    if (!ok) bad.push(text.trim());
  }
  return bad;
}

describe("linked numbers", () => {
  for (const q of DEMO_QUERIES) {
    it(`every figure has a source: ${q.slice(0, 40)}`, async () => {
      const { doc } = await renderReplay(q);
      expect(unsourcedFigures(doc)).toEqual([]);
    });
  }
  it("5 Dec snapshot too", async () => {
    const { doc } = await renderReplay("QRL", "2026-12-05");
    expect(unsourcedFigures(doc)).toEqual([]);
  });
  it("the check itself catches an unsourced number", async () => {
    const { JSDOM } = await import("jsdom");
    const doc = new JSDOM("<p>holds 5032.26 SOL</p>").window.document;
    expect(unsourcedFigures(doc)).toEqual(["holds 5032.26 SOL"]);
  });
});

describe("S4: the money card", () => {
  it("is on /qrl, inside the verdict card, and every number in it has a receipt", async () => {
    const { doc } = await renderReplay("QRL");
    const money = doc.querySelector("[data-money]");
    expect(money).not.toBeNull();
    expect(money!.closest("#verdict")).not.toBeNull();
    expect(money!.textContent).toMatch(/really holds .*Charts show .* in it\..*made all of today/);
    const wrap = doc.createElement("div");
    wrap.innerHTML = money!.outerHTML + (doc.querySelector("#receipts")?.outerHTML ?? "");
    const d2 = doc.implementation.createHTMLDocument("m");
    d2.body.innerHTML = wrap.innerHTML;
    expect(unsourcedFigures(d2)).toEqual([]);
  });
});
