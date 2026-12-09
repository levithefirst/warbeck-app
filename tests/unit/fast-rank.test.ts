import { afterEach, describe, expect, it, vi } from "vitest";
import { FAST_RANK_MS, RANK_READ_MS, resolveTarget } from "@/lib/check";
import { prewarmList } from "@/lib/prewarm";
import { COINS_FAST_MS, LiveSource } from "@/lib/sources/live";

/** Final brief items 6 and 18: famous names that match several coins do not wait the full rank read on a cold page. */
describe("famous names take the fast path", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  for (const [q, id] of [["solana", "solana"], ["usd coin", "usd-coin"], ["doge", "dogecoin"], ["trump", "official-trump"]] as const) {
    it(`${q}: picks ${id} within FAST_RANK_MS of the lists when live ranks hang`, async () => {
      vi.useFakeTimers();
      vi.stubGlobal("fetch", () => new Promise(() => {}));
      let done = false;
      const p = resolveTarget(new LiveSource(), q).then((t) => ((done = true), t));
      await vi.advanceTimersByTimeAsync(COINS_FAST_MS + FAST_RANK_MS + 50);
      // the old budget would still be waiting here
      expect(FAST_RANK_MS).toBeLessThan(RANK_READ_MS);
      expect(done).toBe(true);
      const t = await p;
      expect(t.key).toBe(`asset:coin:${id}`);
    });
  }

  it("the cold names from the break-it test are on the warm list", () => {
    const list = prewarmList().map((q) => q.toLowerCase());
    for (const q of ["trump", "usd coin", "solana", "doge", "apple"]) expect(list).toContain(q);
  });
});
