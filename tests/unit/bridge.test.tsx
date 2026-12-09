import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { check, checkWith, type CheckResult } from "@/lib/check";
import { t } from "@/i18n";
import { FakeSource } from "./fake-source";

const doc = (r: CheckResult) => new JSDOM(renderToStaticMarkup(<CheckView r={r} />)).window.document;
const bitcoin = new FakeSource({
  coins: [
    { id: "bitcoin", symbol: "btc", name: "Bitcoin", platforms: {} },
    { id: "wrapped-bitcoin", symbol: "wbtc", name: "Wrapped Bitcoin", platforms: { solana: "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh" } },
  ],
  markets: { bitcoin: { rank: 1, price: 89000 } },
  pools: [{ address: "PoolBtcCopy1111111111111111111111111111111", baseMint: "BtcCopy1111111111111111111111111111111111", baseName: "Bitcoin", baseSymbol: "BTC" }],
});

describe("R16: brand-new bridge line", () => {
  it("shows under the verdict on /bitcoin (a wrapped case), linked to the coin map receipt", async () => {
    for (const r of [await checkWith(bitcoin, "bitcoin")]) {
      const d = doc(r);
      const line = d.querySelector("#verdict [data-bridge]")!;
      expect(line).not.toBeNull();
      expect(line.textContent).toMatch(/^If a bridge is brand new, CoinGecko may not list it yet, so a real wrapped version could show as a copy\. I read CoinGecko's map on \d{1,2} \w{3} \d{4}\.$/);
      const a = line.querySelector("a[data-src]")!;
      expect(a.textContent).toBe("map");
      expect(d.querySelector(`[data-receipt="${a.getAttribute("data-src")}"]`)).not.toBeNull();
    }
  });
  it("round 3 M4: is absent where nothing is wrapped (/qrl, /usdc), and the footer no longer carries it", async () => {
    expect(doc(await check("USDC", { mode: "replay" })).querySelector("[data-bridge]")).toBeNull();
    expect(doc(await check("QRL", { mode: "replay" })).querySelector("[data-bridge]")).toBeNull();
    expect(t("footer.no_claim")).not.toMatch(/bridge/i);
  });
  it("has no intent language", () => {
    expect(t("bridge.line", { map: "platforms map", date: "5 Dec 2026" })).not.toMatch(/trick|fool|lure|deceiv|pretend|scam|fake/i);
  });
});
