import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as warmGET } from "@/app/api/cron/warm/route";
import { INPUT_MAX, inputTooLong } from "@/lib/limits";
import { prewarmList } from "@/lib/prewarm";
import { COINS_FAST_MS, LiveSource } from "@/lib/sources/live";
import { API_MAX_MS, verdictResponse } from "@/lib/verdict-route";
import { resetSnapshots } from "@/lib/snapshot";
import { FIRST_SLICE, sliceOf } from "@/lib/warm";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

/** Round 3 M5: a cold coin list never holds the headline, warm runs in bounded slices behind a secret, inputs are capped. */
describe("round 3 M5: speed and limits", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("a hung CoinGecko coin list: the bundled map answers within COINS_FAST_MS, labelled as the index", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    const p = new LiveSource().coins();
    await vi.advanceTimersByTimeAsync(COINS_FAST_MS + 10);
    const r = await p;
    expect(r.coins.length).toBeGreaterThan(10_000);
    expect(r.receipt.index).toBe(true);
  });

  it("the prewarm list starts with the demo names and the names judges typed, then the top 300 and every RWA", () => {
    const l = prewarmList();
    expect(l[0]).toBe("QRL");
    const first = sliceOf(l, 0).names;
    expect(first).toHaveLength(FIRST_SLICE);
    for (const q of ["QRL", "TSLA", "dogwifhat", "gold"]) expect(first).toContain(q);
    expect(l.filter((q) => q.startsWith("cg:coin:")).length).toBeGreaterThanOrEqual(250);
    expect(l.filter((q) => q.startsWith("cg:rwa:")).length).toBeGreaterThan(1000);
    expect(l).not.toContain("XMR");
  });

  it("slices cover the whole list once, in order", () => {
    const l = prewarmList();
    const { of } = sliceOf(l, 0);
    const all = Array.from({ length: of }, (_, i) => sliceOf(l, i).names).flat();
    expect(all).toEqual(l);
  });

  it("/api/cron/warm: 503 with no CRON_SECRET, 401 with a wrong one", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await warmGET(new Request("http://x/api/cron/warm?slice=0"))).status).toBe(503);
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect((await warmGET(new Request("http://x/api/cron/warm?slice=0", { headers: { authorization: "Bearer nope" } }))).status).toBe(401);
  });

  it("input over 80 characters answers 400 on the API; links and signatures may be longer", async () => {
    const long = "a".repeat(INPUT_MAX + 1);
    expect(inputTooLong(long)).toBe(true);
    expect(inputTooLong("a".repeat(INPUT_MAX))).toBe(false);
    expect(inputTooLong(`https://solscan.io/tx/${"5".repeat(88)}`)).toBe(false);
    expect(inputTooLong("5".repeat(88))).toBe(false);
    expect(inputTooLong(`https://x.test/${"a".repeat(300)}`)).toBe(true);
    const res = await verdictResponse(new Request(`http://x/api/verdict?q=${long}`), long);
    expect(res.status).toBe(400);
    expect(JSON.stringify(await res.json())).not.toContain(long);
  });

  it("no API call waits past API_MAX_MS, even with every source hung", async () => {
    resetSnapshots();
    vi.useFakeTimers();
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    let done = false;
    const p = verdictResponse(new Request("http://x/api/verdict?q=QRL"), "QRL").then((r) => {
      done = true;
      return r;
    });
    await vi.advanceTimersByTimeAsync(API_MAX_MS + 50);
    expect(done).toBe(true);
    expect((await p).status).toBe(200);
  });
});
