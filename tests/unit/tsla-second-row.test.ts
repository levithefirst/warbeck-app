import { describe, expect, it } from "vitest";
import { checkWith, type CheckOk } from "@/lib/check";
import { FakeSource } from "./fake-source";

const MAPPED = "TSLAqBbv4CNCnzWFeB7LmydAyEiNMJtve7DYKLpdK4S";
const SECOND = "EEiVbQUiSecondBackpackTeslaRow1111111111111";
describe("R3-S10: the second Backpack TSLA row says why it is not the mapped one", () => {
  it("names the mint CoinGecko maps for the same issuer", async () => {
    const src = new FakeSource({
      coins: [{ id: "tesla-backpack-securities", symbol: "tsla", name: "Tesla (Backpack Securities)", platforms: { solana: MAPPED } }],
      rwas: [{ id: "tesla", symbol: "tsla", name: "Tesla", asset_type: "stock" }],
      pools: [
        { address: "P1", baseMint: MAPPED, baseName: "Tesla (Backpack Securities)", baseSymbol: "TSLA", vol24Usd: 100 },
        { address: "P2", baseMint: SECOND, baseName: "Tesla - Backpack Securities", baseSymbol: "TSLA", vol24Usd: 50 },
      ],
      jup: { [SECOND]: { name: "Tesla - Backpack Securities", symbol: "TSLA", isVerified: true } },
    });
    const r = (await checkWith(src, "Tesla")) as CheckOk;
    const row = [...r.unsure, ...r.copies].find((x) => x.mint === SECOND)!;
    expect(row, JSON.stringify(r.unsure.map((x) => x.mint))).toBeTruthy();
    expect(row.reasons.find((x) => x.key === "reason.issuer_mapped_other")?.vars).toMatchObject({ mint: "TSLAqBbv" });
  });
});
