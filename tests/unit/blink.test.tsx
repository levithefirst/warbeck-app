import { renderReplay } from "./render";
import { describe, expect, it } from "vitest";
import { ACTION_HEADERS, ACTIONS_JSON, blinkFrom, checkPost, checkQuery } from "@/lib/blink";
import { check } from "@/lib/check";
import { cardFrom } from "@/lib/share";

describe("blink", () => {
  it("QRL replay: a v2.4 verdict, not disabled, no trade, icon is the share card", async () => {
    const card = cardFrom(await check("QRL", { mode: "replay", snapshot: "2026-12-03" }));
    const b = blinkFrom("QRL", card, "https://warbeck.vercel.app");
    expect(b.type).toBe("action");
    expect("disabled" in b).toBe(false);
    expect(b.links.actions.map((a) => a.type)).toEqual(["external-link", "post"]);
    expect(b.links.actions[0]).toEqual({ type: "external-link", href: "https://warbeck.vercel.app/qrl", label: "Open full verdict" });
    expect(b.links.actions[1].href).toBe("https://warbeck.vercel.app/api/actions/check?q={q}");
    expect(b.links.actions[1].parameters?.[0]).toMatchObject({ name: "q", label: "Check another ticker or mint", required: true });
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
    expect(ACTION_HEADERS["X-Action-Version"]).toBe("2.4");
    expect(ACTIONS_JSON.rules.some((r) => r.apiPath === "/api/actions/verdict/*")).toBe(true);
    expect(ACTIONS_JSON.rules.some((r) => r.apiPath === "/api/actions/check")).toBe(true);
  });
  it("check: the empty form, a bad query and a POST that chains the verdict inline, never a transaction", async () => {
    const route = await import("@/app/api/actions/check/route");
    const empty = await route.GET(new Request("http://x/api/actions/check"));
    expect(empty.headers.get("X-Action-Version")).toBe("2.4");
    expect(empty.headers.get("Access-Control-Allow-Origin")).toBe("*");
    const form = await empty.json();
    expect(form.type).toBe("action");
    expect(form.disabled).toBeUndefined();
    expect(form.links.actions[0].parameters[0].name).toBe("q");
    expect(checkQuery("  QRL ")).toBe("QRL");
    expect(checkQuery("<script>")).toBeNull();
    expect(checkQuery("")).toBeNull();
    const bad = await route.POST(new Request("http://x/api/actions/check", { method: "POST", body: "{}" }));
    expect(bad.status).toBe(400);
    const card = cardFrom(await check("QRL", { mode: "replay", snapshot: "2026-12-03" }));
    const next = blinkFrom("QRL", card, "https://example.test");
    const post = checkPost(card, next);
    expect(post.type).toBe("post");
    expect(post.links.next).toEqual({ type: "inline", action: next });
    expect(JSON.stringify(post)).not.toMatch(/"transaction"/);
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
