import { describe, expect, it } from "vitest";
import { renderReplay } from "./render";

/** Round 3 M6 de-slop and S7: each line once, a short page. */
const textOf = (d: Document) => (d.body.textContent ?? "").replace(/\s+/g, " ");
const countOf = (s: string, needle: string | RegExp) => (typeof needle === "string" ? s.split(needle).length - 1 : (s.match(new RegExp(needle, "g")) ?? []).length);

describe("round 3 M6: de-slop", () => {
  it("/qrl: under 150 KB, 'It is called' at most once, the floor line once", async () => {
    const { html, doc } = await renderReplay("QRL", "2026-12-05");
    const text = textOf(doc);
    console.log("qrl html KB", Math.round(html.length / 1024), "called", countOf(text, "It is called"), "floor", countOf(text, /every count is a floor/));
    expect(html.length).toBeLessThan(150 * 1024);
    expect(countOf(text, "It is called")).toBeLessThanOrEqual(1);
    expect(countOf(text, /every count is a floor/)).toBe(1);
  });
});

describe("round 3 M6: one line each", () => {
  it("the identity line is six words, and the matched-ticker line hides when nothing else shares the ticker", async () => {
    const { doc } = await renderReplay("QRL", "2026-12-05");
    const text = textOf(doc);
    expect(text).toContain("Identity only. Not safety. Not price.");
    expect(text).not.toContain("Verdicts are about identity only");
    expect(text).not.toContain("I matched the ticker QRL");
    expect(countOf(text, "A floor, not a census")).toBe(0);
  });

  it("ANT: issued by Backpack Securities with CoinGecko's count, no allowlist wording, and the Not sure headline names its signs", async () => {
    const { doc } = await renderReplay("ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe", "2026-12-05");
    const text = textOf(doc);
    expect(text).not.toMatch(/on my list of/);
    expect(text).toMatch(/Issued by Backpack Securities, which CoinGecko lists for \d+ other stocks\./);
    expect(text).toMatch(/Not sure about this mint\. (Jupiter verifies it\.|Jupiter did not answer\.)? ?CoinGecko does not map it to Anthropic yet\./);
    expect(text).not.toContain("the signs disagree");
  });
});

describe("R3-S7: a long copy list loads past the first ten on demand", () => {
  it("/qrl: ten cards in the HTML, the rest behind Show the other N, linked to the same read's JSON", async () => {
    const { doc } = await renderReplay("QRL", "2026-12-05");
    const more = doc.querySelector('[data-group="more-copies"]')!;
    expect(more.querySelectorAll("[data-token]").length).toBe(0);
    expect(more.querySelector("summary")!.textContent).toMatch(/^Show the other \d+ \(10 of \d+ shown\)$/);
    expect(more.querySelector('a[href^="/api/verdict/QRL?mode=replay"]')).not.toBeNull();
  });
});
