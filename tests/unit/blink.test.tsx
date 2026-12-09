import { renderReplay } from "./render";
import { describe, expect, it } from "vitest";
import { ACTION_HEADERS, ACTIONS_JSON, blinkFrom } from "@/lib/blink";
import { check } from "@/lib/check";
import { cardFrom } from "@/lib/share";

describe("blink", () => {
  it("QRL replay: a disabled verdict, no trade, icon is the share card", async () => {
    const card = cardFrom(await check("QRL", { mode: "replay", snapshot: "2026-12-03" }));
    const b = blinkFrom("QRL", card, "https://warbeck.vercel.app");
    expect(b.type).toBe("action");
    expect(b.disabled).toBe(true);
    expect(b.label).toBe("Verdict: Copy");
    expect(b.icon).toBe("https://warbeck.vercel.app/card/qrl.png");
    expect(b.title).toBe("There's no real QRL on Solana");
    expect(b.description).toContain("28");
    expect(b.description).toContain("https://warbeck.vercel.app/qrl");
    expect(JSON.stringify(b)).not.toMatch(/transaction|swap|buy/i);
  });
  it("CORS headers and actions.json rules", () => {
    expect(ACTION_HEADERS["Access-Control-Allow-Origin"]).toBe("*");
    expect(ACTION_HEADERS["Access-Control-Allow-Methods"]).toBe("GET,POST,PUT,OPTIONS");
    expect(ACTIONS_JSON.rules.some((r) => r.apiPath === "/api/actions/verdict/*")).toBe(true);
  });
});

describe("swap link", () => {
  it("only on CoinGecko-mapped mints: none for QRL, one per real Anthropic mint", async () => {
    const qrl = (await renderReplay("QRL")).doc;
    expect(qrl.querySelectorAll("[data-swap]").length).toBe(0);
    const ant = (await renderReplay("Anthropic")).doc;
    const real = Array.from<Element>(ant.querySelectorAll('[data-bucket="real"]')).map((e) => e.getAttribute("data-token"));
    const swaps = Array.from<Element>(ant.querySelectorAll("[data-swap]")).map((e) => e.getAttribute("data-swap"));
    expect(swaps.length).toBe(3);
    expect(swaps.sort()).toEqual(real.sort());
  });
});
