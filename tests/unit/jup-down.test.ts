import { beforeEach, describe, expect, it } from "vitest";
import { apiJson } from "@/lib/api";
import { checkWith, type CheckOk } from "@/lib/check";
import { cardFrom } from "@/lib/share";
import { blinkFrom } from "@/lib/blink";
import { resetSnapshots, snapshotFor } from "@/lib/snapshot";
import { FakeSource, pool } from "./fake-source";

/**
 * Round 3 M1: a Jupiter outage never turns stock copies into Not sure, Jupiter is asked twice, a read
 * without Jupiter is not kept for 15 minutes, and every surface shows the same copy, Not sure and mention counts.
 */
const COPY = "TeSLAoffiCiALXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX1";
const COPY2 = "TeSLAsecondXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX2";
const MENTION = "TeSLAmentionXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX3";
const XSTOCK = "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB";

const world = (jupDown: boolean) =>
  new FakeSource({
    coins: [{ id: "tesla-xstock", symbol: "tslax", name: "Tesla xStock", platforms: { solana: XSTOCK } }],
    rwas: [{ id: "tesla", symbol: "tsla", name: "Tesla", asset_type: "stock" }],
    pools: [
      pool({ address: "P1", baseMint: COPY, baseName: "Tesla official", baseSymbol: "Tesla", vol24Usd: 500 }),
      pool({ address: "P2", baseMint: COPY2, baseName: "Tesla", baseSymbol: "TSLA", vol24Usd: 300 }),
      pool({ address: "P3", baseMint: MENTION, baseName: "Tesla Cybertruck Fan Club", baseSymbol: "CYBR", vol24Usd: 100 }),
    ],
    jupDown,
  });

describe("round 3 M1: Jupiter down", () => {
  beforeEach(() => resetSnapshots());

  it("keeps 'Tesla official' (symbol Tesla) a Copy, with no witness-down reason on any row", async () => {
    const r = (await checkWith(world(true), "TSLA")) as CheckOk;
    expect(r.kind).toBe("asset");
    const off = r.copies.find((c) => c.mint === COPY);
    expect(off?.verdict).toBe("copy");
    expect(r.unsure).toHaveLength(0);
    for (const row of [...r.copies, ...r.unsure]) expect(row.reasons.map((x) => x.key)).not.toContain("reason.witness_down");
  });

  it("gives the same rows whether Jupiter answered or not", async () => {
    const down = (await checkWith(world(true), "TSLA")) as CheckOk;
    const up = (await checkWith(world(false), "TSLA")) as CheckOk;
    expect(down.copies.map((c) => c.mint).sort()).toEqual(up.copies.map((c) => c.mint).sort());
    expect(down.mentions.map((c) => c.mint)).toEqual(up.mentions.map((c) => c.mint));
  });

  it("asks Jupiter twice, and a read without it is not complete, so it is kept 60 s only", async () => {
    const src = world(true);
    const r = (await checkWith(src, "TSLA")) as CheckOk;
    expect(src.calls.jupiter).toBe(2);
    expect(r.counts.complete).toBe(false);
    const up = world(false);
    const ok = (await checkWith(up, "TSLA")) as CheckOk;
    expect(up.calls.jupiter).toBe(1);
    expect(ok.counts.complete).toBe(true);
  });

  it("page payload, API, card and Blink carry the same copy, Not sure and mention counts", async () => {
    const r = (await snapshotFor("TSLA", { mode: "live" }, { source: world(false) })) as CheckOk;
    const api = apiJson(r) as { tally: { copies: number; unsure: number; mentions: number }; stamp: string };
    const card = cardFrom(r);
    const blink = blinkFrom("tsla", card, "https://example.test");
    expect(api.tally).toEqual({ copies: r.copies.length, unsure: r.unsure.length, mentions: r.mentions.length });
    expect(card.n).toBe(api.tally.copies);
    expect(card.unsure).toBe(api.tally.unsure);
    expect(card.mentions).toBe(api.tally.mentions);
    expect(blink.description).toContain(api.stamp);
    expect(blink.description).toContain(String(api.tally.copies));
  });
});
