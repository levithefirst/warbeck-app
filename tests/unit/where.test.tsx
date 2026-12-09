import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { check, checkWith, type CheckOk } from "@/lib/check";
import { cardFrom } from "@/lib/share";
import { parseExchangeRanks, parseTickers } from "@/lib/sources/tickers";
import { FakeSource } from "./fake-source";
import type { Coin, Ticker } from "@/lib/types";

const doc = (r: unknown) => new JSDOM(renderToStaticMarkup(<CheckView r={r as CheckOk} />)).window.document;

describe("R8: where the real asset trades", () => {
  it("QRL replay: up to 5 exchanges with volume and trust, a note that I did not check them", async () => {
    const r = (await check("QRL", { mode: "replay" })) as CheckOk;
    expect(r.trades?.tickers.map((x) => x.exchange)).toEqual(["MEXC", "Biconomy.com", "XT.COM"]);
    const d = doc(r);
    const card = d.querySelector("[data-where]")!;
    expect(card.textContent).toContain("Where to buy the real one");
    expect(card.textContent).toContain("CoinGecko lists these markets. I did not check them.");
    expect(card.textContent).not.toContain("trust: not given");
    expect(card.querySelectorAll("[data-ticker]").length).toBe(3);
    expect(card.querySelector('[data-ticker="MEXC"] a[target=_blank]')?.getAttribute("href")).toBe("https://www.mexc.com/exchange/QRL_USDT");
    // every number in the card has a receipt on the page
    const ids = new Set(Array.from<Element>(d.querySelectorAll("[data-receipt]")).map((e) => e.getAttribute("data-receipt")));
    for (const el of Array.from<Element>(card.querySelectorAll("[data-src]"))) expect(ids.has(el.getAttribute("data-src"))).toBe(true);
  });

  it("the share card ends with where real QRL trades", async () => {
    const card = cardFrom(await check("QRL", { mode: "replay" }));
    expect(card.line.endsWith("Real QRL trades on MEXC, Biconomy.com and XT.COM.")).toBe(true);
  });

  it("parser: one row per exchange, at most 5, no link unless CoinGecko gives one, stale rows dropped", () => {
    const mk = (name: string, usd: number, url: string | null, stale = false) => ({ base: "X", target: "USDT", market: { name }, converted_volume: { usd }, trade_url: url, is_stale: stale, trust_score: "green" });
    const rows: Ticker[] = parseTickers(
      { tickers: [mk("A", 5, null), mk("A", 9, "https://a.example/x"), mk("B", 8, "http://insecure.example"), mk("C", 7, null, true), mk("D", 6, null), mk("E", 5, null), mk("F", 4, null), mk("G", 3, null)] },
      "cg-tickers",
    );
    expect(rows.map((x) => x.exchange)).toEqual(["A", "B", "D", "E", "F"]);
    expect(rows[0].url).toBe("https://a.example/x");
    expect(rows[1].url).toBeNull();
  });

  describe("S5: order and wording", () => {
    const tk = (name: string, id: string, usd: number, trust: string | null) => ({ base: "X", target: "USDT", market: { name, identifier: id }, converted_volume: { usd }, trust_score: trust });
    const ex = parseExchangeRanks([{ id: "big", trust_score_rank: 2 }, { id: "mid", trust_score_rank: 40 }], "cg-exchanges");

    it("trust null on every row: no trust text, and busiest first", async () => {
      const rows = parseTickers({ tickers: [tk("Small", "small", 5, null), tk("Busy", "busy", 50, null), tk("Mid", "midv", 20, null)] }, "cg-tickers");
      expect(rows.map((x) => x.exchange)).toEqual(["Busy", "Mid", "Small"]);
      const r = (await checkWith(new FakeSource({ coins: [{ id: "q", symbol: "qq", name: "Qq Coin", platforms: {} }] }), "Qq Coin")) as CheckOk;
      const html = doc({ ...r, trades: { tickers: rows } }).querySelector("[data-where]")!;
      expect(html.textContent).not.toMatch(/trust/i);
    });

    it("a mix: green first, then CoinGecko's top 100 exchanges by their place, then the rest by volume", () => {
      const rows = parseTickers(
        { tickers: [tk("Huge", "huge", 900, null), tk("Mid", "mid", 10, null), tk("Big", "big", 5, null), tk("Green", "green", 1, "green")] },
        "cg-tickers",
        5,
        ex,
      );
      expect(rows.map((x) => x.exchange)).toEqual(["Green", "Big", "Mid", "Huge"]);
      expect(rows[1]).toMatchObject({ exRank: 2, exRankReceiptId: "cg-exchanges" });
      expect(rows[3].exRank).toBeNull();
    });

    it("the 'I did not check them' note sits above the list; no markets says so", async () => {
      const r = (await checkWith(new FakeSource({ coins: [{ id: "q", symbol: "qq", name: "Qq Coin", platforms: {} }] }), "Qq Coin")) as CheckOk;
      const rows = parseTickers({ tickers: [tk("Busy", "busy", 50, null)] }, "cg-tickers");
      const card = doc({ ...r, trades: { tickers: rows } }).querySelector("[data-where]")!;
      const note = card.querySelector("[data-not-checked]")!;
      const list = card.querySelector("[data-ticker]")!;
      expect(note.compareDocumentPosition(list) & 4).toBeTruthy(); // the list follows the note
      const none = doc({ ...r, trades: { tickers: [] } }).querySelector("[data-where]")!;
      expect(none.textContent).toContain("CoinGecko lists no markets for it.");
    });
  });

  const BTC_WRAPPED = "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh";
  const coins: Coin[] = [
    { id: "bitcoin", symbol: "btc", name: "Bitcoin", platforms: {} },
    { id: "wrapped-bitcoin-wormhole", symbol: "wbtc", name: "Wormhole Wrapped Bitcoin", platforms: { solana: BTC_WRAPPED } },
  ];
  it("wrapped versions carry the note, the mint has a copy button and a Solscan link", async () => {
    const r = (await checkWith(new FakeSource({ coins, markets: { bitcoin: { rank: 1 } } }), "Bitcoin")) as CheckOk;
    expect(r.case).toBe("wrapped");
    const card = doc(r).querySelector("[data-where]")!;
    expect(card.textContent).toContain("Wrapped versions are not the native coin.");
    expect(card.querySelector(`[data-copy-mint="${BTC_WRAPPED}"]`)).not.toBeNull();
    expect(card.querySelector(`a[href="https://solscan.io/token/${BTC_WRAPPED}"]`)).not.toBeNull();
  });

  it("tickers that fail hide the exchanges part, and with no Solana mint the whole card", async () => {
    class NoTickers extends FakeSource {
      async tickers() {
        return null;
      }
    }
    const r = (await checkWith(new NoTickers({ coins: [{ id: "quantum-resistant-ledger", symbol: "qrl", name: "Quantum Resistant Ledger", platforms: {} }] }), "QRL")) as CheckOk;
    expect(r.trades).toBeNull();
    expect(doc(r).querySelector("[data-where]")).toBeNull();
  });

  it("stock tokens are listed with their issuer", async () => {
    const r = (await check("Anthropic", { mode: "replay" })) as CheckOk;
    const card = doc(r).querySelector("[data-where]")!;
    expect(card.textContent).toContain("tokenized products CoinGecko maps");
    expect(card.querySelectorAll("[data-where-mint]").length).toBe(3);
  });
});
