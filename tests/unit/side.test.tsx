// @vitest-environment jsdom
import { act, fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { extensionLines, parseMintAccount, programLine, TOKEN_2022, TOKEN_PROGRAM } from "@/lib/mint-facts";
import { marketFactsOf } from "@/lib/real-coin";
import { copyLed, colOf, sideCopyOf, sideRealOf } from "@/components/SideServer";
import { FirstCopy, FIRST_COPY_KEY } from "@/components/FirstCopy";
import { t } from "@/i18n";
import type { CheckOk, TokenRow } from "@/lib/check";

const M = "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo";
const acc = (owner: string, info: Record<string, unknown>) => ({ owner, data: { parsed: { type: "mint", info } } });

describe("mint account as plain facts", () => {
  it("reads program, decimals and both authorities", () => {
    const f = parseMintAccount(M, acc(TOKEN_PROGRAM, { decimals: 6, mintAuthority: null, freezeAuthority: "X" }))!;
    expect(f).toMatchObject({ program: "spl", decimals: 6, mintAuthority: "revoked", freezeAuthority: "set", extensions: [] });
    expect(programLine(f)).toEqual({ key: "ext.classic" });
    expect(parseMintAccount(M, { owner: TOKEN_PROGRAM, data: { parsed: { type: "account", info: {} } } })).toBeNull();
    expect(parseMintAccount(M, null)).toBeNull();
  });
  it("names only the Token-2022 extensions that touch a holder's tokens", () => {
    const f = parseMintAccount(
      M,
      acc(TOKEN_2022, {
        decimals: 6,
        mintAuthority: "A",
        freezeAuthority: "A",
        extensions: [
          { extension: "mintCloseAuthority", state: { closeAuthority: "A" } },
          { extension: "permanentDelegate", state: { delegate: "A" } },
          { extension: "transferFeeConfig", state: { newerTransferFee: { transferFeeBasisPoints: 0 }, transferFeeConfigAuthority: "A" } },
          { extension: "transferHook", state: { authority: "A", programId: null } },
          { extension: "metadataPointer", state: {} },
        ],
      }),
    )!;
    expect(extensionLines(f).map((x) => x.key)).toEqual(["ext.permanent_delegate", "ext.transfer_fee_zero"]);
    expect(programLine(f)).toEqual({ key: "ext.t22_has", vars: { n: 2 } });
    const fee = extensionLines({ program: "token-2022", extensions: [{ extension: "transferFeeConfig", state: { newerTransferFee: { transferFeeBasisPoints: 250 } } }] });
    expect(t(fee[0].key, fee[0].vars)).toBe("Takes 2.5% of every transfer.");
    expect(programLine({ program: "token-2022", extensions: [] })).toEqual({ key: "ext.t22_none" });
  });
  it("no score and no safety words in any of these lines", () => {
    for (const k of (["ext.classic", "ext.t22_none", "ext.permanent_delegate", "side.foot", "side.auth_revoked", "first.one", "first.two", "first.three"]))
      expect(t(k).toLowerCase()).not.toMatch(/\bsafe\b|\brug|score|\/100/);
  });
});

describe("market facts from GeckoTerminal", () => {
  it("keeps the numbers it was given and nothing else", () => {
    const m = marketFactsOf(M, { data: { attributes: { name: "PayPal USD", symbol: "PYUSD", decimals: 6, price_usd: "1.0", market_cap_usd: null, fdv_usd: "100", total_reserve_in_usd: "5" } } }, "u", "now")!;
    expect(m).toMatchObject({ priceUsd: 1, marketCapUsd: null, fdvUsd: 100, liquidityUsd: 5, decimals: 6 });
    expect(marketFactsOf(M, {}, "u", "now")).toBeNull();
  });
});

const row = (o: Partial<TokenRow>) => ({ mint: "C", name: "Bonk", symbol: "BONK", verdict: "copy", bucket: "copy", reasons: [], pools: [], firstPool: null, vol24: 0, jup: null, coinId: null, issuer: null, market: null, ...o }) as TokenRow;
const page = (o: Partial<CheckOk>) => ({ kind: "asset", case: "own_mint", headline: { verdict: "real" }, copies: [row({})], real: [], focus: null, biggest: null, asset: { asset: { name: "Bonk", symbol: "bonk", platforms: { solana: "R" } } }, ...o }) as unknown as CheckOk;

describe("side by side", () => {
  it("compares a pasted copy, or the biggest copy on a name page, with the real Solana mint", () => {
    expect(sideCopyOf(page({ kind: "mint", focus: row({ mint: "P" }) }))?.mint).toBe("P");
    expect(sideCopyOf(page({ biggest: { row: row({ mint: "B" }) } as CheckOk["biggest"] }))?.mint).toBe("B");
    expect(sideRealOf(page({}))?.mint).toBe("R");
    expect(sideRealOf(page({ case: "none" }))).toBeNull();
    expect(sideCopyOf(page({ kind: "mint", focus: row({ bucket: "real" }) }))).toBeNull();
  });
  it("uses only what the pool read: held money is blank unless the vault was read", () => {
    const p = { address: "p", liquidityUsd: 1000, quoteUsd: 3, vol24Usd: 1, createdAt: "2026-12-01T00:00:00Z", receiptId: "gt", reserve: { status: "not_read", why: "cap" } };
    expect(colOf(row({ pools: [p] as unknown as TokenRow["pools"] }))).toMatchObject({ shownLiq: 1000, heldUsd: null, firstPoolAt: "2026-12-01T00:00:00Z" });
    const read = { ...p, reserve: { status: "read", amount: 3, quoteSymbol: "USDC", quoteMint: "u", vault: null, method: "vault", receiptId: "rpc" } };
    expect(colOf(row({ pools: [read] as unknown as TokenRow["pools"] }))).toMatchObject({ heldUsd: 3, heldSrc: "rpc" });
  });
  it("the explainer shows on copy-led answers only", () => {
    expect(copyLed(page({}))).toBe(true);
    expect(copyLed(page({ copies: [] }))).toBe(false);
    expect(copyLed(page({ kind: "mint", focus: row({ bucket: "real" }) }))).toBe(false);
  });
});

describe("first-copy explainer", () => {
  it("shows three steps once, and stays gone after Got it", async () => {
    localStorage.clear();
    const a = render(<FirstCopy />);
    await act(async () => {});
    expect(a.container.querySelectorAll("[data-first-copy] li").length).toBe(3);
    fireEvent.click(a.container.querySelector("[data-first-copy-close]")!);
    expect(localStorage.getItem(FIRST_COPY_KEY)).toBe("1");
    expect(a.container.querySelector("[data-first-copy]")).toBeNull();
    a.unmount();
    const b = render(<FirstCopy />);
    await act(async () => {});
    expect(b.container.querySelector("[data-first-copy]")).toBeNull();
  });
});
