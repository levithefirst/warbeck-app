import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { check, checkWith, freshCopies, type CheckOk, type TokenRow } from "@/lib/check";
import { FakeSource } from "./fake-source";

const READ = "2026-12-06T12:00:00.000Z";
const row = (mint: string, createdAt: string | null) => ({ mint, firstPool: createdAt ? { createdAt } : null }) as unknown as TokenRow;

describe("R21: new in the day before the read", () => {
  it("matches a hand count, measured from the read time", () => {
    const f = freshCopies(
      [
        row("a", "2026-12-06T11:00:00Z"), // 1 h before: new
        row("b", "2026-12-05T12:30:00Z"), // 23.5 h before: new
        row("c", "2026-12-05T11:00:00Z"), // 25 h: day 1
        row("d", "2026-12-01T00:00:00Z"), // 5.5 days: day 5
        row("e", "2026-11-01T00:00:00Z"), // older than a week
        row("f", null), // no date
        row("g", "2026-12-07T00:00:00Z"), // after the read: ignored
      ],
      READ,
    );
    expect(f.k).toBe(2);
    expect(f.n).toBe(7);
    expect(f.days).toEqual([0, 1, 0, 0, 0, 1, 2]);
  });

  it("the replay QRL page shows the line, every number sourced", async () => {
    const r = (await check("QRL", { mode: "replay" })) as CheckOk;
    const d = new JSDOM(renderToStaticMarkup(<CheckView r={r} />)).window.document;
    const line = d.querySelector("[data-fresh]")!;
    expect(line).not.toBeNull();
    expect(line.textContent).toBe(`${r.fresh.k} of these ${r.fresh.n} first traded in the day before this read.`);
    // hand count straight from the first-pool dates on the page's own copies
    const at = Date.parse(r.readAt);
    const hand = r.copies.filter((c) => c.firstPool && at - Date.parse(c.firstPool.createdAt!) < 86_400_000 && Date.parse(c.firstPool.createdAt!) <= at).length;
    expect(r.fresh.k).toBe(hand);
    const ids = new Set(Array.from<Element>(d.querySelectorAll("[data-receipt]")).map((e) => e.getAttribute("data-receipt")));
    for (const el of Array.from<Element>(line.querySelectorAll("[data-src]"))) expect(ids.has(el.getAttribute("data-src"))).toBe(true);
  });

  it("no line when there are no copies", async () => {
    const src = new FakeSource({ coins: [{ id: "usd-coin", symbol: "usdc", name: "USDC", platforms: { solana: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v" } }], pools: [] });
    const r = (await checkWith(src, "USDC")) as CheckOk;
    expect(new JSDOM(renderToStaticMarkup(<CheckView r={r} />)).window.document.querySelector("[data-fresh]")).toBeNull();
  });
});
