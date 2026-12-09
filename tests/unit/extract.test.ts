import { describe, expect, it } from "vitest";
import { extractTargets, fullHref, sharedText, PASTE_MAX } from "@/lib/extract";

const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const PUMP = "https://pump.fun/coin/939jtYn2sEZxoXW5Dmg2Y3NTDJUD9PqQr6DbyWLJpump";

describe("paste anything", () => {
  it("pulls tickers, mints and token links out of a whole post, in order", () => {
    const { items, more } = extractTargets(`$QRL is sending 🚀 and $wif too. CA: ${BONK}. Chart: ${PUMP}. Follow https://x.com/someone/status/123`);
    expect(items.map((x) => [x.kind, x.q])).toEqual([
      ["ticker", "QRL"],
      ["ticker", "WIF"],
      ["mint", BONK],
      ["link", PUMP],
    ]);
    expect(more).toBe(0);
  });
  it("a price is not a ticker, and repeats count once", () => {
    expect(extractTargets("$100 in, $BONK $bonk $BONK").items.map((x) => x.q)).toEqual(["BONK"]);
  });
  it("a link that holds no token is skipped, never searched as a name", () => {
    expect(extractTargets("look https://t.me/somegroup and https://x.com/a/status/1").items).toEqual([]);
  });
  it("the same mint as a link and bare counts once", () => {
    expect(extractTargets(`https://solscan.io/token/${BONK} ${BONK}`).items.length).toBe(1);
  });
  it("checks at most 5 and says how many more there were", () => {
    const r = extractTargets("$AA $BB $CC $DD $EE $FF $GG");
    expect(r.items.length).toBe(PASTE_MAX);
    expect(r.more).toBe(2);
  });
  it("reads a phone share as one message, and opens each item on its full page", () => {
    expect(sharedText({ title: "gm", text: "$QRL", url: PUMP })).toBe(`gm $QRL ${PUMP}`);
    expect(fullHref({ q: "QRL", kind: "ticker", label: "$QRL" })).toBe("/QRL");
    expect(fullHref({ q: BONK, kind: "mint", label: BONK })).toBe(`/?q=${BONK}`);
  });
});
