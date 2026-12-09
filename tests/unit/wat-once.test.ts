import { describe, expect, it } from "vitest";
import { t } from "@/i18n";
import { hhmmOf, payloadFrom } from "@/lib/payload";
import { checkWith, type CheckOk } from "@/lib/check";
import { FakeSource } from "./fake-source";

/** Round 5 item 3: a partial card line said "read 07:23 WAT WAT". The zone is said once. */
describe("round 5: WAT once", () => {
  it("hhmmOf drops the date and the zone", () => {
    expect(hhmmOf("7 Dec 2026, 07:23 WAT")).toBe("07:23");
    expect(hhmmOf("07:23 WAT")).toBe("07:23");
    expect(hhmmOf("7 Dec 2026, 07:23")).toBe("07:23");
  });

  it("every card line that carries a time says WAT exactly once", async () => {
    for (const k of ["share.card_line_partial", "share.card_line_partial_none"]) expect(t(k, { n: 3, at: hhmmOf("7 Dec 2026, 07:23 WAT") }).match(/WAT/g)).toHaveLength(1);
    const REAL = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
    class Cut extends FakeSource {
      async searchPools(specs: Parameters<FakeSource["searchPools"]>[0]) {
        return { ...(await super.searchPools(specs)), complete: false };
      }
    }
    const pools = [
      { address: "RealPool".padEnd(44, "r"), baseMint: REAL, baseName: "USDT", baseSymbol: "USDT", vol24Usd: 9e6, liquidityUsd: 9e7 },
      { address: "Copy".padEnd(44, "p"), baseMint: "Copy".padEnd(44, "c"), baseName: "Tether USD", baseSymbol: "USDT", vol24Usd: 9, liquidityUsd: 9 },
    ];
    const r = (await checkWith(new Cut({ coins: [{ id: "tether", symbol: "usdt", name: "Tether", platforms: { solana: REAL } }], markets: { tether: { rank: 3, price: 1 } }, pools }), "USDT")) as CheckOk;
    const p = payloadFrom(r);
    expect(p.state).toBe("partial");
    expect(p.line).toMatch(/read \d\d:\d\d WAT\.$/);
    expect(p.line.match(/WAT/g)).toHaveLength(1);
  });
});
