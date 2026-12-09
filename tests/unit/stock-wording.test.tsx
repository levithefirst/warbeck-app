import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { en } from "@/i18n/en";
import { t } from "@/i18n";
import { check, stockWord } from "@/lib/check";
import { resolveAsset } from "@/lib/match";
import { cardFrom } from "@/lib/share";
import { renderReplay } from "./render";

const g = JSON.parse(readFileSync("fixtures/golden/coins-2026-12-06.slim.json", "utf8"));

describe("R3: tokens that track the price, never the shares themselves", () => {
  it("no dictionary string overclaims", () => {
    const all = Object.values(en).join("\n");
    expect(all).not.toMatch(/Real \{name\} is on Solana through/);
    expect(all).not.toMatch(/The stock itself has no contract/);
  });
  it("/anthropic H1 says the shares are private and the tokens only claim exposure (final brief item 19)", async () => {
    const { doc } = await renderReplay("Anthropic");
    const h1 = doc.querySelector("h1")!.textContent!;
    expect(h1).toContain("isn't public, so its shares can't be on Solana");
    expect(h1).toContain("claim exposure to its private shares");
    expect(h1).not.toMatch(/tokenized Anthropic stock/i);
    expect(doc.body.textContent).not.toMatch(/Real Anthropic is on Solana|The stock itself has no contract/);
    expect(doc.querySelectorAll('[data-verdict="real"]').length).toBeGreaterThan(0);
    expect(doc.body.textContent).toContain("Mapped tokenized product");
  });
  it("issuer plus ticker on each mapped row, never three identical labels", async () => {
    const { doc } = await renderReplay("Anthropic");
    const titles = Array.from<Element>(doc.querySelectorAll('[data-bucket="real"] h3')).map((h) => h.textContent!.trim());
    expect(titles.length).toBe(3);
    expect(new Set(titles).size).toBe(3);
  });
  it("/tsla and /nvda use stock wording, not pre-IPO", () => {
    for (const q of ["TSLA", "NVDA"]) {
      const r = resolveAsset(q, g.coins, g.rwas, {})!;
      expect(r.asset.kind).toBe("rwa");
      expect(stockWord(r.asset.assetType)).toBe("stock");
      expect(t(`headline.${stockWord(r.asset.assetType)}`, { name: r.asset.name, n: 4 })).toMatch(new RegExp(`^You can't buy real ${r.asset.name} shares on Solana\\. You can buy 4 tokens that track the price`));
    }
    expect(stockWord(resolveAsset("Anthropic", g.coins, g.rwas, {})!.asset.assetType)).toBe("preipo");
  });
  it("OG card text for /anthropic has no double spaces and uses the page wording", async () => {
    const r = await check("Anthropic", { mode: "replay", snapshot: "2026-12-03" });
    const card = cardFrom(r);
    for (const s of [card.title, card.line, card.date]) expect(s).not.toMatch(/ {2}/);
    expect(card.title).toContain("claim exposure to its private shares");
  });
});

describe("final brief item 19: pre-IPO by id as well as by name", () => {
  it("cg:rwa:anthropic (the id every page runs) keeps the pre-IPO wording", async () => {
    const r = await check("cg:rwa:anthropic", { mode: "replay" });
    expect(r.kind).toBe("asset");
    if (r.kind !== "asset") return;
    expect(r.headline.key).toBe("headline.preipo");
    expect(cardFrom(r).title).toContain("claim exposure to its private shares");
    expect(cardFrom(r).title).not.toMatch(/track the price/);
  });
});
