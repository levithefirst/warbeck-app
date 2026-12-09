import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { check, checkWith, suggest, type CheckOk } from "@/lib/check";
import { parseInput } from "@/lib/input";
import { FakeSource } from "./fake-source";

const MINT = "939jtYn2sEZxoXW5Dmg2Y3NTDJUD9PqQr6DbyWLJpump";
const PAIR = "DPKWjcR4dL4XsUCk3oseHEnMcU9xpqiYzFniGHkG3R6E";
const USDT_EVM = "0xdAC17F958D2ee523a2206206994597C13D831ec7";
const USDT_SOL = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";

describe("R7: input parser", () => {
  it.each([
    ["$QRL", { kind: "text", text: "QRL" }],
    ["$qrl token", { kind: "text", text: "qrl" }],
    ["＄QRL", { kind: "text", text: "QRL" }],
    ["Quantum Resistant Ledger", { kind: "text", text: "Quantum Resistant Ledger" }],
  ])("%s", (q, want) => expect(parseInput(q)).toEqual(want));

  it.each([
    [`https://pump.fun/coin/${MINT}`, "pumpfun", MINT],
    [`pump.fun/coin/${MINT}`, "pumpfun", MINT],
    [`https://dexscreener.com/solana/${PAIR}`, "dexscreener", PAIR],
    [`https://jup.ag/swap/SOL-${MINT}`, "jupiter", MINT],
    [`https://jup.ag/swap?sell=So11111111111111111111111111111111111111112&outputMint=${MINT}`, "jupiter", MINT],
    [`https://birdeye.so/token/${MINT}?chain=solana`, "birdeye", MINT],
    [`https://gmgn.ai/sol/token/abc123_${MINT}`, "gmgn", MINT],
    [`https://photon-sol.tinyastro.io/en/lp/${PAIR}`, "photon", PAIR],
    [`https://axiom.trade/meme/${PAIR}`, "axiom", PAIR],
    [`https://solscan.io/token/${MINT}`, "solscan-token", MINT],
    [`https://solscan.io/account/${PAIR}`, "solscan-account", PAIR],
    [MINT, "plain", MINT],
  ])("%s", (q, from, address) => expect(parseInput(q)).toEqual({ kind: "address", address, from }));

  it("DexScreener writes pair ids in lower case; they stay a pair id", () => {
    expect(parseInput(`https://dexscreener.com/solana/${PAIR.toLowerCase()}`)).toEqual({ kind: "dexpair", id: PAIR.toLowerCase(), from: "dexscreener" });
  });

  it("EVM addresses, plain and in explorer links", () => {
    expect(parseInput(USDT_EVM)).toEqual({ kind: "evm", address: USDT_EVM, from: "plain" });
    expect(parseInput(`https://etherscan.io/token/${USDT_EVM}`)).toEqual({ kind: "evm", address: USDT_EVM, from: "etherscan" });
  });
});

describe("R7: EVM contract to the asset", () => {
  const coins = [{ id: "tether", symbol: "usdt", name: "Tether", platforms: { ethereum: USDT_EVM.toLowerCase(), solana: USDT_SOL } }];
  it("USDT's Ethereum contract resolves to Tether, with its Solana mint", async () => {
    const r = (await checkWith(new FakeSource({ coins, markets: { tether: { rank: 3, price: 1 } } }), USDT_EVM)) as CheckOk;
    expect(r.kind).toBe("asset");
    expect(r.asset.asset.id).toBe("tether");
    expect(r.case).toBe("own_mint");
    expect(r.headline.vars.mint).toBe(USDT_SOL);
    expect(r.pasted).toEqual({ from: "plain", evm: USDT_EVM });
  });
  it("a contract the coin list does not hold asks the source once", async () => {
    class Src extends FakeSource {
      contractCalls = 0;
      async coinByContract() {
        this.contractCalls++;
        return null;
      }
    }
    const s = new Src({ coins });
    const r = await checkWith(s, "0x0000000000000000000000000000000000000001");
    expect(r.kind).toBe("nomatch");
    expect(s.contractCalls).toBe(1);
  });
});

describe("R7: the live contract lookup stops after 4 chains", () => {
  it("4 calls, then gives up", async () => {
    const { LiveSource } = await import("@/lib/sources/live");
    let n = 0;
    vi.stubGlobal("fetch", async () => {
      n++;
      return new Response(JSON.stringify({ error: "coin not found" }), { status: 404 });
    });
    try {
      expect(await new LiveSource().coinByContract("0x0000000000000000000000000000000000000002")).toBeNull();
      expect(n).toBe(4);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("R7: not in the map, did you mean", () => {
  it("unknown names say what it means, never the old wording", async () => {
    const r = await check("zzqxwarbecknotacoin", { mode: "replay" });
    expect(r.kind).toBe("nomatch");
    const en = readFileSync("src/i18n/en.ts", "utf8");
    expect(en).toContain("Not in CoinGecko's map yet");
    expect(en).toContain("That does not mean it is safe or unsafe. It means I have nothing to compare it with.");
    expect(en).not.toMatch(/no coin or stock with that name|no coin with that name/);
  });

  const g = JSON.parse(readFileSync("fixtures/golden/coins-2026-12-06.slim.json", "utf8"));
  const coins = g.coins.map((c: { id: string; symbol: string; name: string; platforms: Record<string, string> }) => ({ id: c.id, symbol: c.symbol, name: c.name, platforms: c.platforms }));
  const ranks = Object.fromEntries(g.coins.filter((c: { market_cap_rank?: number }) => c.market_cap_rank).map((c: { id: string; market_cap_rank: number }) => [c.id, c.market_cap_rank]));
  const src = { fallbackRanks: () => ranks };
  it.each([
    ["Anthropik", "Anthropic"],
    ["bonkk", "Bonk"],
    ["Quantum Resistant Ledgr", "Quantum Resistant Ledger"],
  ])("%s -> %s", (q, name) => {
    const s = suggest(q, coins, g.rwas, src);
    expect(s[0]?.name).toBe(name);
  });
});
