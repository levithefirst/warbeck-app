import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { ExampleLine } from "@/components/CheckView";
import { check } from "@/lib/check";
import { payloadFrom } from "@/lib/payload";

describe("R3-S6: the home page says it is an example", () => {
  it("QRL: an Example tag and one line with the same count as the page, sourced", async () => {
    const r = await check("QRL", { mode: "replay", snapshot: "2026-12-03" });
    const d = new JSDOM(renderToStaticMarkup(<ExampleLine r={r} />)).window.document;
    const p = d.querySelector("[data-example]")!;
    const n = payloadFrom(r).count!;
    expect(p.textContent).toBe(`ExampleQRL: no real QRL on Solana, ${n.toLocaleString("en-US")} copies.`);
    expect(p.querySelector("[data-src]")!.textContent).toBe(n.toLocaleString("en-US"));
  });

  it("an asset with a real Solana mint gets no example line", async () => {
    const r = await check("USDC", { mode: "replay", snapshot: "2026-12-03" });
    expect(renderToStaticMarkup(<ExampleLine r={r} />)).toBe("");
  });
});
