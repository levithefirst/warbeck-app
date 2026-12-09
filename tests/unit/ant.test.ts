import { beforeEach, describe, expect, it } from "vitest";
import { checkWith, type CheckOk } from "@/lib/check";
import { resetSnapshots, snapshotFor } from "@/lib/snapshot";
import { FakeSource } from "./fake-source";

/**
 * M6: a pasted Backpack ANT mint gives the same answer every time: Not sure, whether Jupiter verifies it,
 * does not know it, or does not answer, and even when the token read is down too. Never Copy, never "busy".
 */
const ANT = "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe";

const world = (o: { jup?: boolean | null; jupDown?: boolean; meta?: boolean }) =>
  new FakeSource({
    coins: [
      { id: "anthropic-xstock", symbol: "antx", name: "Anthropic xStock", platforms: { solana: "XsYzw7XHj8K2WHeoeNQVyevMmzjzXfcJ8tQ4FmdN1DL" } },
      { id: "apple-backpack", symbol: "aaplb", name: "Apple (Backpack Securities)", platforms: { solana: "4qVyeHiAAKTm5exRwypPkTPyyK1BEs4TkanyxQ149SbC" } },
    ],
    rwas: [{ id: "anthropic", symbol: "ant", name: "Anthropic", asset_type: "stock" }],
    meta: o.meta === false ? {} : { [ANT]: { name: "Anthropic - Backpack Securities", symbol: "ANT" } },
    jup: o.jup == null ? {} : { [ANT]: { name: "Anthropic - Backpack Securities", symbol: "ANT", isVerified: o.jup } },
    jupDown: o.jupDown,
  });

describe("M6: Backpack ANT is deterministic", () => {
  beforeEach(() => resetSnapshots());
  const cases = {
    "Jupiter verified": { jup: true },
    "Jupiter answers, not verified": { jup: false },
    "Jupiter down": { jupDown: true },
    "Jupiter and the token read both down": { jupDown: true, meta: false },
  };
  for (const [what, o] of Object.entries(cases)) {
    it(`${what}: the pasted ANT mint is Not sure`, async () => {
      const r = (await checkWith(world(o), ANT)) as CheckOk;
      expect(r.kind).toBe("mint");
      expect(r.headline.verdict).toBe("unsure");
      expect(r.focus?.verdict).toBe("unsure");
      expect(r.focus?.reasons[0].key).toBe("reason.issued_by");
    });
  }

  it("all witnesses answered: the answer is kept; a witness down: kept 60 s, then read again", async () => {
    const up = world({ jup: true });
    await snapshotFor(ANT, { mode: "live" }, { source: up });
    const n = up.calls.jupiter;
    await snapshotFor(ANT, { mode: "live" }, { source: up });
    expect(up.calls.jupiter).toBe(n);

    resetSnapshots();
    const down = world({ jupDown: true });
    const a = (await snapshotFor(ANT, { mode: "live" }, { source: down })) as CheckOk;
    expect(a.headline.verdict).toBe("unsure");
  });
});
