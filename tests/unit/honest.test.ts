import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { apiJson } from "@/lib/api";
import { checkWith, type CheckOk } from "@/lib/check";
import { cardFrom } from "@/lib/share";
import { resetSnapshots } from "@/lib/snapshot";
import { FakeSource } from "./fake-source";

/** S2: one message per state. A search that never answered shows no count anywhere; a cut-short one says it is a floor. */
const world = () =>
  new FakeSource({
    coins: [{ id: "quantum-resistant-ledger", symbol: "qrl", name: "Quantum Resistant Ledger", platforms: { "": "" } }],
    markets: { "quantum-resistant-ledger": { rank: 900, price: 1 } },
    pools: [{ address: "HFbVkXAtMY6kWtZWSoiuHL4ebtS44aN71qjLBZEK7CF1", baseMint: "2GvuoQ9CJUTTPCfYCU43vDWNbtdptSaykZfQQAWyfkSK", baseName: "QRL", baseSymbol: "QRL", vol24Usd: 5 }],
  });
const FAILED = /did not answer/;
const FLOOR = /I read \d+ search pages? on/;
const text = (html: string) => html.replace(/<[^>]+>/g, "");

describe("S2: honest failure and partial wording", () => {
  beforeEach(() => resetSnapshots());

  it("a search with no pages: retried once, one failure message, no count on page, API or card", async () => {
    const src = world();
    let asked = 0;
    src.searchPools = async () => {
      asked++;
      return { pools: [], receipts: [], pagesRead: 0, complete: false };
    };
    const r = (await checkWith(src, "QRL")) as CheckOk;
    expect(asked).toBe(2);
    const html = text(renderToStaticMarkup(createElement(CheckView, { r })));
    expect(html).toMatch(/I retried once/);
    expect(html).toMatch(FAILED);
    expect(html).not.toMatch(FLOOR);
    expect(html).not.toMatch(/Refresh for more|keep the page fast/);
    const j = apiJson(r) as { count: number | null; counts: { copyTokens: number | null } };
    expect(j.count).toBeNull();
    expect(j.counts.copyTokens).toBeNull();
    expect(cardFrom(r).n).toBeNull();
    expect(cardFrom(r).line).toMatch(/I retried once/);
  });

  it("a search cut short: the floor note, no failure message, no 'refresh for more'", async () => {
    const src = world();
    const orig = src.searchPools.bind(src);
    src.searchPools = async (specs) => ({ ...(await orig(specs)), pagesRead: 1, complete: false });
    const r = (await checkWith(src, "QRL")) as CheckOk;
    const html = text(renderToStaticMarkup(createElement(CheckView, { r })));
    expect(html).toMatch(FLOOR);
    expect(html).toMatch(/there may be more/);
    expect(html).not.toMatch(FAILED);
    expect(html).not.toMatch(/Refresh for more|keep the page fast/i);
  });
});
