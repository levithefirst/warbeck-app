import { describe, expect, it } from "vitest";
import { check, type CheckOk } from "@/lib/check";
import { watNaive } from "@/lib/format";
import { t } from "@/i18n";

const ok = (r: Awaited<ReturnType<typeof check>>) => {
  expect(["asset", "mint"]).toContain(r.kind);
  return r as CheckOk;
};

describe("3 Dec 2026 labelled replay (judge default)", () => {
  it("QRL: no real QRL on Solana, 28 copy tokens across 36 pools", async () => {
    const r = ok(await check("QRL", { mode: "replay", snapshot: "2026-12-03" }));
    expect(r.headline.key).toBe("headline.not_on_solana");
    expect(r.headline.verdict).toBe("copy");
    expect(r.real).toHaveLength(0);
    expect(r.counts.copyTokens).toBe(28);
    expect(r.counts.copyPools).toBe(36);
    expect(r.asset.market).toMatchObject({ rank: 204, price: 1.58 });
    expect(r.hero.length).toBeGreaterThanOrEqual(2);
  });

  it("banner date comes from the fixture's captured_at_wat", async () => {
    const r = ok(await check("QRL", { mode: "replay", snapshot: "2026-12-03" }));
    expect(r.snapshot?.capturedAtWat).toMatch(/^2026-12-03T20:49/);
    expect(t("banner.replay", { date: watNaive(r.snapshot!.capturedAtWat) })).toBe("Replay of data captured 3 Dec 2026, 20:49 WAT. Prices have moved.");
  });

  it("the oldest one is still a copy: 8ehhvGzb, first pool 7 Mar 2026, from search", async () => {
    const r = ok(await check("QRL", { mode: "replay", snapshot: "2026-12-03" }));
    expect(r.oldest?.row.mint).toBe("8ehhvGzbc7N7eFa5MnrqdYQWBMBe4ttfSVMsK6JNpump");
    expect(r.oldest?.pool.address).toBe("2MZfT69MQ3Nujwhu6Rc5oa8WwdajxJfPihx97LawL4Cv");
    expect(r.oldest?.pool.createdAt?.slice(0, 10)).toBe("2026-03-07");
    expect(r.oldest?.row.verdict).toBe("copy");
  });

  it("FgukSm3i: $15.09M traded, pool holds 0.000000001 SOL quote side", async () => {
    const r = ok(await check("QRL", { mode: "replay", snapshot: "2026-12-03" }));
    const row = r.copies.find((c) => c.mint === "FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx")!;
    const p = row.pools[0];
    expect(p.vol24Usd! / 1e6).toBeCloseTo(15.09, 1);
    expect(p.reserve).toMatchObject({ status: "read", amount: 1e-9 });
  });

  it("caps reserve reads at the 12 busiest copy pools and marks the rest not read", async () => {
    const r = ok(await check("QRL", { mode: "replay", snapshot: "2026-12-03" }));
    const pools = r.copies.flatMap((c) => c.pools);
    expect(pools.filter((p) => p.reserve.status === "read")).toHaveLength(12);
    expect(pools.filter((p) => p.reserve.status === "not_read").every((p) => p.reserve.status === "not_read" && p.reserve.why === "cap")).toBe(true);
  });

  it("Anthropic: 3 CoinGecko-mapped issuers, Backpack ANT Not sure, named copies", async () => {
    const r = ok(await check("Anthropic", { mode: "replay", snapshot: "2026-12-03" }));
    expect(r.asset.asset.kind).toBe("rwa");
    expect(r.real.map((x) => x.mint).sort()).toEqual(
      ["XsYzw7XHj8K2WHeoeNQVyevMmzjzXfcJ8tQ4FmdN1DL", "5Kz7Xs8iWvEZFBsyAVDVKgEzNc8KTFxE7eX2Q9jondo", "Pren1FvFX6J3E4kXhJuCiAD5aDmGEb7qJRncwA8Lkhw"].sort(),
    );
    expect(r.real.every((x) => x.market?.price != null)).toBe(true);
    expect(r.unsure.map((x) => x.mint)).toEqual(["ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe"]);
    const names = r.copies.map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(["Anthropic | Official Team", "Anthropic"]));
    // M3: a name that only mentions Anthropic, with its own ticker, is listed apart and never a Copy
    expect(r.mentions.map((c) => c.name)).toContain("Anthropic Ai");
    expect(r.copies.find((c) => c.name === "Anthropic")?.symbol).toBe("ANT");
    // AntonGPT tokens stay in the collapsed same-symbol group
    expect(r.copies.some((c) => /antongpt/i.test(c.name))).toBe(false);
    expect(r.sameSymbol.filter((c) => /antongpt/i.test(c.name)).length).toBeGreaterThanOrEqual(15);
  });

  it("paste a copy mint: Copy", async () => {
    const r = ok(await check("FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx", { mode: "replay", snapshot: "2026-12-03" }));
    expect(r.kind).toBe("mint");
    expect(r.focus?.verdict).toBe("copy");
  });

  it("paste a pump.fun link: resolves the mint, Copy", async () => {
    const r = ok(await check("https://pump.fun/coin/939jtYn2sEZxoXW5Dmg2Y3NTDJUD9PqQr6DbyWLJpump", { mode: "replay", snapshot: "2026-12-03" }));
    expect(r.focus?.mint).toBe("939jtYn2sEZxoXW5Dmg2Y3NTDJUD9PqQr6DbyWLJpump");
    expect(r.focus?.verdict).toBe("copy");
  });

  it("paste a DexScreener pair link: resolves the pool to its token, Copy", async () => {
    const r = ok(await check("https://dexscreener.com/solana/DPKWjcR4dL4XsUCk3oseHEnMcU9xpqiYzFniGHkG3R6E", { mode: "replay", snapshot: "2026-12-03" }));
    expect(r.focus?.mint).toBe("939jtYn2sEZxoXW5Dmg2Y3NTDJUD9PqQr6DbyWLJpump");
  });

  it("paste Backpack ANT: Not sure, with the issuer reason", async () => {
    const r = ok(await check("ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe", { mode: "replay", snapshot: "2026-12-03" }));
    expect(r.focus?.verdict).toBe("unsure");
    expect(r.focus?.reasons.map((x) => x.key)).toEqual(["reason.issued_by", "reason.not_mapped_yet", "reason.jup_verified"]);
  });

  it("paste a real issuer mint (Backed xStock): Real", async () => {
    const r = ok(await check("https://solscan.io/token/XsYzw7XHj8K2WHeoeNQVyevMmzjzXfcJ8tQ4FmdN1DL", { mode: "replay", snapshot: "2026-12-03" }));
    expect(r.focus?.verdict).toBe("real");
    expect(r.asset.asset.id).toBe("anthropic");
  });

  it("replay says when a query was not recorded", async () => {
    const r = await check("Bitcoin", { mode: "replay", snapshot: "2026-12-03" });
    expect(r.kind).toBe("unrecorded");
  });

  it("unknown name: CoinGecko has no coin or stock with that name", async () => {
    const r = await check("zzqxwarbecknotacoin", { mode: "replay", snapshot: "2026-12-03" });
    expect(r.kind).toBe("nomatch");
  });
});

describe("5 Dec 2026 build-day capture (second snapshot)", () => {
  it("QRL: 72 copy tokens (a floor), oldest via address lookup is still 8ehhvGzb", async () => {
    const r = ok(await check("QRL", { mode: "replay", snapshot: "2026-12-05" }));
    expect(r.copies.filter((c) => c.pools.some((p) => p.via === "search"))).toHaveLength(72);
    expect(r.asset.market).toMatchObject({ rank: 187, price: 1.62 });
    expect(r.oldest?.pool.via).toBe("address");
    expect(r.oldest?.pool.createdAt?.slice(0, 10)).toBe("2026-03-07");
    const searchOnly = r.copies.flatMap((c) => c.pools).filter((p) => p.via === "search" && p.createdAt).sort((a, b) => a.createdAt!.localeCompare(b.createdAt!))[0];
    expect(searchOnly.baseMint).toBe("GxXV8NnkasB7psemDHdFvnND43yw9XG3c6j9EtnYpump");
    expect(searchOnly.createdAt?.slice(0, 10)).toBe("2026-03-31");
  });

  it("939jtYn2 by-address read is 5.841008864 SOL, not the 3 Dec 5,032.26", async () => {
    const r = ok(await check("QRL", { mode: "replay", snapshot: "2026-12-05" }));
    const p = r.copies.flatMap((c) => c.pools).find((x) => x.address === "DPKWjcR4dL4XsUCk3oseHEnMcU9xpqiYzFniGHkG3R6E")!;
    expect(p.reserve).toMatchObject({ status: "read", amount: 5.841008864 });
  });
});
