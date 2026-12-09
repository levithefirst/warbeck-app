import { beforeEach, describe, expect, it } from "vitest";
import { checkWith, mintHead, type CheckResult } from "@/lib/check";
import { pastedGuesses } from "@/lib/match";
import { payloadFrom } from "@/lib/payload";
import { apiJson } from "@/lib/api";
import { resetSnapshots } from "@/lib/snapshot";
import type { Receipt } from "@/lib/types";
import { FakeSource, type FakeData } from "./fake-source";

/**
 * Final round, items 1, 2 and 16. A pasted token links to a famous asset only on an exact name or ticker
 * match (wrapper labels taken off), never on a word inside its name. A token that copies no famous name gets
 * its own facts, not "nothing to compare it with". A mint no source answered for is asked once more.
 */
const POW = "BgerVbrKMELEkMRr27tEhANoKHTkqkt6TpHkzpWepump";
const CURVE = "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh";
const SWAP = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";

const data = (over: Partial<FakeData> = {}): FakeData => ({
  coins: [
    { id: "proof-platform", symbol: "proof", name: "PROOF Platform", platforms: { ethereum: "0x9b4a" } },
    { id: "tether", symbol: "usdt", name: "Tether", platforms: { ethereum: "0xdac1", solana: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB" } },
  ],
  markets: { "proof-platform": { rank: 2400, price: 0.1 }, tether: { rank: 3, price: 1 } },
  meta: { [POW]: { name: "Proof of Wojak", symbol: "POW" } },
  pools: [
    { address: CURVE, baseMint: POW, baseName: "Proof of Wojak", baseSymbol: "POW", dex: "pump-fun", createdAt: "2026-12-07T19:56:15Z", liquidityUsd: 8289, vol24Usd: 26949 },
    { address: SWAP, baseMint: POW, baseName: "Proof of Wojak", baseSymbol: "POW", dex: "pumpswap", createdAt: "2026-12-07T21:10:00Z", liquidityUsd: 1200, vol24Usd: 300 },
  ],
  reserves: { [CURVE]: 41.5 },
  info: { [POW]: { holders: 84, mintAuthority: "revoked", freezeAuthority: "revoked", launchpad: { completed: true, progress: 100 } } },
  ...over,
});

describe("item 2: a pasted token links only on an exact name or ticker", () => {
  beforeEach(() => resetSnapshots());

  it("Proof of Wojak (POW) is not tied to PROOF Platform because its name starts with Proof", async () => {
    const start = await mintHead(new FakeSource(data()), POW);
    // the old rule tried the first word of the name ("Proof") and matched PROOF Platform's ticker
    expect("head" in start ? start.head.asset.id : null).toBeNull();
    if (!("final" in start)) throw new Error("expected a final answer");
    expect(start.final.kind).toBe("nomatch");
  });

  it("a ticker-only match to an obscure coin (pow, rank 11,914) is not a copy: the facts card, state not_a_copy", async () => {
    const d = data();
    d.coins = [...d.coins, { id: "pow", symbol: "pow", name: "Pow", platforms: {} }];
    d.markets = { ...d.markets, pow: { rank: 11914, price: 0.0001 } };
    const r = await checkWith(new FakeSource(d), POW);
    expect(r.kind).toBe("nomatch");
    if (r.kind !== "nomatch") return;
    expect(r.token?.name).toBe("Proof of Wojak");
    expect(payloadFrom(r).state).toBe("not_a_copy");
    expect((apiJson(r) as { state?: string }).state).toBe("not_a_copy");
  });

  it("a ticker match to a famous coin (top 1,000) still links, so a token called USDT is checked", async () => {
    const COPY = "F3sCvPfmh1oX1mxPCm2gS7ChTJ5F8mWJu1khwYXWem1w";
    const start = await mintHead(new FakeSource(data({ meta: { [COPY]: { name: "Dollar Pump", symbol: "USDT" } } })), COPY);
    if (!("head" in start)) throw new Error("expected a head");
    expect(start.head.asset.id).toBe("tether");
  });

  it("guesses are the name, the name without wrapper labels, and the ticker: never a word inside the name", () => {
    expect(pastedGuesses("Proof of Wojak", "POW")).toEqual(["Proof of Wojak", "POW"]);
    expect(pastedGuesses("Tether USD (Wormhole)", "USDTet")).toContain("Tether USD");
    expect(pastedGuesses("USDC-ERC20", "USDC-ERC20")).toContain("USDC");
    expect(pastedGuesses("SOL-USDC", "SOL-USDC")).toContain("USDC");
    expect(pastedGuesses("Bitcoin Hyper", "HYPER")).toEqual(["Bitcoin Hyper", "HYPER"]);
  });

  it("an exact name still links: a token called Tether is checked against Tether", async () => {
    const COPY = "F3sCvPfmh1oX1mxPCm2gS7ChTJ5F8mWJu1khwYXWem1w";
    const start = await mintHead(new FakeSource(data({ meta: { [COPY]: { name: "Tether", symbol: "USDT" } } })), COPY);
    if (!("head" in start)) throw new Error("expected a head");
    expect(start.head.asset.id).toBe("tether");
    expect(start.head.focus.verdict).toBe("copy");
  });
});

describe("item 1: a token that copies no famous name shows its own facts", () => {
  beforeEach(() => resetSnapshots());

  it("name, launchpad, first pool, what the pool really holds, holders and both authorities", async () => {
    const r = (await checkWith(new FakeSource(data()), POW)) as Extract<CheckResult, { kind: "nomatch" }>;
    expect(r.kind).toBe("nomatch");
    const f = r.token!;
    expect(f).toBeTruthy();
    expect(f.name).toBe("Proof of Wojak");
    expect(f.symbol).toBe("POW");
    expect(f.launchpad).toBe("Pump.fun");
    expect(f.firstPool?.at).toBe("2026-12-07T19:56:15Z");
    expect(f.onCurve).toBe(false);
    expect(f.pool?.address).toBe(CURVE);
    expect(f.pool?.reserve.status).toBe("read");
    expect(f.holders).toBe(84);
    expect(f.mintAuthority).toBe("revoked");
    expect(f.freezeAuthority).toBe("revoked");
    // every fact has its receipt on the page
    const ids = new Set(r.receipts.map((x: Receipt) => x.id));
    expect(ids.has("rpc")).toBe(true);
    expect(ids.has(f.src.info!)).toBe(true);
  });

  it("the API and the card say it plainly, not failed", async () => {
    const r = await checkWith(new FakeSource(data()), POW);
    const p = payloadFrom(r);
    expect(p.state).toBe("not_a_copy");
    expect(p.title).toBe("Proof of Wojak (POW) doesn't copy any famous name");
    expect(p.line).toContain("84 holders");
    expect(apiJson(r).state).toBe("not_a_copy");
  });

  it("a pool that was not read shows no chart figure", async () => {
    const r = (await checkWith(new FakeSource(data({ reserves: {} })), POW)) as Extract<CheckResult, { kind: "nomatch" }>;
    expect(r.token?.pool?.reserve.status).toBe("not_read");
    expect(payloadFrom(r).line).not.toMatch(/\$/);
  });
});

describe("item 16: a valid mint no source answered for is asked once more", () => {
  it("the second try's answer is used", async () => {
    class Flaky extends FakeSource {
      tries = 0;
      async jupiter(mints: string[]) {
        this.tries++;
        if (this.tries === 1) return { byMint: {}, receipts: [] };
        return super.jupiter(mints);
      }
      metaTries = 0;
      async tokenMeta(mint: string) {
        this.metaTries++;
        return this.metaTries === 1 ? { meta: null, receipt: null } : super.tokenMeta(mint);
      }
    }
    const src = new Flaky(data());
    const r = await checkWith(src, POW);
    expect(src.tries).toBe(2);
    expect(r.kind).toBe("nomatch");
    expect((r as { token?: unknown }).token).toBeTruthy();
  });

  it("when both tries fail it says so and what to do next", async () => {
    const r = await checkWith(new FakeSource(data({ jupDown: true, meta: {} })), POW);
    expect(r.kind).toBe("unavailable");
    expect(r.kind === "unavailable" && r.retried).toBe(true);
    expect(r.kind === "unavailable" && r.mint).toBe(POW);
  });
});
