import { describe, expect, it } from "vitest";
import { classify, relationTo, type Asset } from "@/lib/match";

/**
 * M3: Copy only on the asset's exact identity. A name that merely contains the asset's name is "mentions":
 * listed apart, verdict null, never counted. Rows from live reads on 6 Dec 2026.
 */
const coin = (id: string, name: string, symbol: string): Asset => ({ kind: "coin", id, name, symbol, platforms: {} });
const tether = coin("tether", "Tether", "usdt");
const eth = coin("ethereum", "Ethereum", "eth");
const btc = coin("bitcoin", "Bitcoin", "btc");
const qrl = coin("quantum-resistant-ledger", "Quantum Resistant Ledger", "qrl");
const usdc = coin("usd-coin", "USDC", "usdc");
const tsla: Asset = { kind: "rwa", id: "tesla", name: "Tesla", symbol: "tsla", platforms: {}, assetType: "stock" };

const rel = (name: string, symbol: string, a: Asset) => relationTo({ mint: "m", name, symbol }, a);

describe("M3: Copy only on an exact name or ticker", () => {
  it.each([
    ["Tether Gold", "XAUT", tether, "mentions"],
    ["Ethereum Name Service", "ENS", eth, "mentions"],
    ["American Bitcoin Reserve", "ABR", btc, "mentions"],
    ["Bitcoin Cash", "BCH", btc, "mentions"],
    ["Quantum Resistant Bitcoin", "qrBTC", btc, "mentions"],
    ["USDC FAUCET", "USDCFAUCET", usdc, "mentions"],
    ["QRL Token", "QRL", qrl, "name"],
    // decision: a wrapper word on the asset's ticker is still the asset's name; CoinGecko lists no such version, so Copy
    ["Wrapped QRL", "WQRL", qrl, "name"],
    ["Tesla official", "TSLA", tsla, "name"],
    ["Tesla official", "Tesla", tsla, "name"],
    ["Ethereum CTO", "ETH", eth, "name"],
    ["USDC-ERC20", "USDC-ERC20", usdc, "name"],
    ["SOL-USDC", "SOL-USDC", usdc, "name"],
    ["TRC20-USDC", "TRC20-USDC", usdc, "name"],
    ["Tether USD", "USDT", tether, "name"],
    ["Quantum Resistant Ledger", "QRL", qrl, "name"],
    ["QRL", "Q R L", qrl, "name"],
    ["UpSideDownCat", "USDC", usdc, "symbol"],
    ["Dogwifhat", "WIF", btc, "none"],
  ] as const)("%s (%s) against %s", (name, symbol, asset, want) => {
    expect(rel(name, symbol, asset)).toBe(want);
  });

  it("a mentions token gets the plain reason and no verdict", () => {
    const c = classify({ mint: "m", name: "Tether Gold", symbol: "XAUT" }, { asset: tether, family: [], coinByMint: new Map(), coins: [], src: { coins: "cg-coins" } });
    expect(c.bucket).toBe("mentions");
    expect(c.verdict).toBeNull();
    expect(c.reasons).toEqual([{ key: "reason.mentions", vars: { token: "Tether Gold", asset: "Tether" }, src: "cg-coins" }]);
  });
});
