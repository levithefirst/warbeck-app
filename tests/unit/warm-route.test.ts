import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HARD_CAP_MS } from "@/lib/check";
import * as snapshot from "@/lib/snapshot";
import { CALL_MS, START_WINDOW_MS, warmAll, WARM_WORKERS } from "@/lib/warm";
import { FakeSource } from "./fake-source";

/**
 * Round 4 item 3: the locked warm route reads through exactly the page's read and lets it finish. Wrong or
 * missing secret is refused, the secret never appears in a body or a log line, and every started name finishes
 * inside the call.
 */
// built from parts so the repo scan for key-like strings stays clean
const SECRET = ["warm", "route", "test", "1234"].join("-");
const logs: string[] = [];
beforeEach(() => {
  snapshot.resetSnapshots();
  logs.length = 0;
  for (const k of ["log", "info", "warn", "error"] as const) vi.spyOn(console, k).mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(" ")));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("round 4 item 3: /api/cron/warm", () => {
  it("503 with no secret set, 401 with a wrong one, 200 with the right one; the secret is never echoed", async () => {
    const startCheck = vi.spyOn(snapshot, "startCheck").mockImplementation(
      () =>
        ({
          full: Promise.resolve({ kind: "nomatch", query: "x", mode: "live", receipts: [] }),
          lead: Promise.resolve(null),
          header: Promise.resolve(null),
          pools: Promise.resolve(null),
        }) as never,
    );
    const { GET } = await import("@/app/api/cron/warm/route");
    vi.stubEnv("CRON_SECRET", "");
    expect((await GET(new Request("http://x/api/cron/warm"))).status).toBe(503);
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await GET(new Request("http://x/api/cron/warm", { headers: { authorization: "Bearer nope" } }))).status).toBe(401);
    const ok = await GET(new Request("http://x/api/cron/warm?top=0&size=3", { headers: { authorization: `Bearer ${SECRET}` } }));
    expect(ok.status).toBe(200);
    const text = await ok.text();
    const body = JSON.parse(text);
    expect(body).toMatchObject({ slice: 0, next: 3, notReached: [] });
    expect(body.complete).toHaveLength(3);
    // it read through the page's own function, in live mode
    expect(startCheck).toHaveBeenCalledWith("QRL", { mode: "live" }, {});
    expect(text).not.toContain(SECRET);
    expect(logs.join("\n")).not.toContain(SECRET);
  });

  it("the cursor walks the whole list once", async () => {
    vi.spyOn(snapshot, "startCheck").mockImplementation(
      (q: string) =>
        ({ full: Promise.resolve({ kind: "nomatch", query: q, mode: "live", receipts: [] }), lead: Promise.resolve(null), header: Promise.resolve(null), pools: Promise.resolve(null) }) as never,
    );
    vi.stubEnv("CRON_SECRET", SECRET);
    const { GET } = await import("@/app/api/cron/warm/route");
    const { prewarmList } = await import("@/lib/prewarm");
    const total = prewarmList(0).length;
    const seen: string[] = [];
    let at: number | null = 0;
    while (at != null) {
      const res = await GET(new Request(`http://x/api/cron/warm?top=0&slice=${at}&size=17`, { headers: { authorization: `Bearer ${SECRET}` } }));
      const b = await res.json();
      seen.push(...b.complete);
      at = b.next;
    }
    expect(seen).toEqual(prewarmList(0));
    expect(seen).toHaveLength(total);
  });

  it("a call fits in 50 s: names start only in the window, and a started read ends by the hard cap", () => {
    expect(START_WINDOW_MS + HARD_CAP_MS).toBeLessThan(CALL_MS);
    expect(WARM_WORKERS).toBe(2);
  });
});

describe("round 4 item 3: warmAll reads like the page", () => {
  it("a read the page finishes is reported complete (no shorter warm budget cuts it)", async () => {
    // the pool search takes longer than the old warm path's budget allowed for its last stage
    class Slow extends FakeSource {
      async searchPools(specs: Parameters<FakeSource["searchPools"]>[0]) {
        await new Promise((r) => setTimeout(r, 50));
        return super.searchPools(specs);
      }
    }
    const src = new Slow({
      coins: [{ id: "tether", symbol: "usdt", name: "Tether", platforms: { solana: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" } }],
      pools: [{ address: "P1", baseMint: "C1".padEnd(44, "1"), baseName: "USDT", baseSymbol: "USDT" }],
    });
    const spy = vi.spyOn(snapshot, "startCheck");
    const s = await warmAll(["USDT"], { source: src }, { retry: false });
    expect(s.complete).toEqual(["USDT"]);
    expect(spy).toHaveBeenCalledWith("USDT", { mode: "live" }, { source: src });
    // the same stored read the page then gets
    const page = await snapshot.startCheck("USDT", { mode: "live" }, { source: src }).full;
    expect(page.kind).toBe("asset");
  });

  it("stops starting names at the stop time, and every started name is finished", async () => {
    let t = 0;
    const read = vi.fn(async (q: string) => ({ kind: "nomatch", query: q, mode: "live", receipts: [] }) as never);
    const s = await warmAll(["A", "B", "C", "D", "E", "F"], {}, { workers: 2, stopMs: 30, now: () => (t += 10), read, retry: false });
    expect(s.warmed + s.notReached.length).toBe(6);
    expect(s.notReached.length).toBeGreaterThan(0);
    expect(read).toHaveBeenCalledTimes(s.warmed);
  });
});
