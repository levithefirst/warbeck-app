import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { checkWith, type CheckOk } from "@/lib/check";
import { t } from "@/i18n";
import { FakeSource } from "./fake-source";

const REAL = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
const COPY = "F3sCvPfmh1oX1mxPCm2gS7ChTJ5F8mWJu1khwYXWem1w";

const tether = () =>
  new FakeSource({
    coins: [{ id: "tether", symbol: "usdt", name: "Tether", platforms: { ethereum: "0xdac1", solana: REAL } }],
    markets: { tether: { rank: 3, price: 1 } },
    pools: [{ address: "PoolTetherCopy11111111111111111111111111111", baseMint: COPY, baseName: "Tether USD", baseSymbol: "USDT", vol24Usd: 10 }],
    jup: { [COPY]: { name: "Tether USD", symbol: "USDT", isVerified: false } },
  });

describe("a pasted copy of an asset that lives on Solana leads with the copy", () => {
  it("headline says this mint is a copy and names the real mint; the page leads with the pasted token", async () => {
    const r = (await checkWith(tether(), COPY)) as CheckOk;
    expect(r.kind).toBe("mint");
    expect(r.focus?.verdict).toBe("copy");
    expect(r.headline.verdict).toBe("copy");
    expect(r.headline.key).toBe("headline.mint_copy_real");
    expect(t(r.headline.key, r.headline.vars as Record<string, string | number>)).toContain("This mint is a copy. The real Tether is");
    const html = renderToStaticMarkup(<CheckView r={r} />);
    expect(html).not.toContain("Real Tether is on Solana");
    expect(html.indexOf('id="focus"')).toBeGreaterThan(-1);
    expect(html.indexOf('id="focus"')).toBeLessThan(html.indexOf('id="verdict"'));
  });
  it("pasting the real mint still says Real", async () => {
    const r = (await checkWith(tether(), REAL)) as CheckOk;
    expect(r.headline.verdict).toBe("real");
    expect(r.headline.key).toBe("headline.mint_real");
    expect(r.assetHeadline?.key).toBe("headline.own_mint");
  });
});
