import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { CheckView } from "@/components/CheckView";
import { TxView } from "@/components/TxView";
import { WalletView } from "@/components/WalletView";
import { apiJson } from "@/lib/api";
import { blinkFrom } from "@/lib/blink";
import { check, checkWith, type CheckOk, type CheckResult } from "@/lib/check";
import { cardFrom, shareSentence } from "@/lib/share";
import { sourceFor } from "@/lib/snapshot";
import { TX_FIXTURE, txCheck } from "@/lib/tx";
import { ReplayWalletReads, walletCheck } from "@/lib/wallet";
import { en } from "@/i18n/en";
import { FakeSource } from "./fake-source";
import { callSites, varsOf } from "./template-vars";

/**
 * Round 4 item 1: no "{name}"-style text on any surface. The page, the API JSON, the share card and the Blink are
 * rendered for a fixed list in replay (and a fake commodity for Gold), and nothing may match a template var.
 */
const PLACEHOLDER = /\{[A-Za-z_][A-Za-z0-9_]*(:[^}]*)?\}/;
const textOf = (html: string) => new JSDOM(html).window.document.body.textContent ?? "";

const GOLD_BACKED = ["tether-gold", "pax-gold", "kinesis-gold", "tether-gold-tokens", "matrixdock-gold", "streamex-gldy"];
/** A commodity with CoinGecko's backed tokens (ids from its category list) and xStock-style funds, each with a Solana mint. */
const commodity = (name: string, id: string, backedIds: string[], funds: number) =>
  new FakeSource({
    coins: [
      ...backedIds.map((cid, i) => ({ id: cid, symbol: `b${i}`, name: cid.replace(/-/g, " "), platforms: { ethereum: `0x${i}`, solana: `${id}B${i}`.padEnd(44, "1") } })),
      ...Array.from({ length: funds }, (_, i) => ({ id: `${id}-xstock-${i}`, symbol: `${id.slice(0, 3)}x`, name: `${name} xStock`, platforms: { solana: `${id}F${i}`.padEnd(44, "2") } })),
    ],
    rwas: [{ id, symbol: id.slice(0, 3), name, asset_type: "commodity" }],
    pools: [{ address: `Pool${id}`, baseMint: `${id}C`.padEnd(44, "3"), baseName: name, baseSymbol: name.toUpperCase() }],
  });

function surfaces(q: string, r: CheckResult): Array<[string, string]> {
  const card = cardFrom(r);
  const blink = blinkFrom(q, card, "https://example.test");
  return [
    ["page", textOf(renderToStaticMarkup(<CheckView r={r} />))],
    ["api", JSON.stringify(apiJson(r))],
    ["card", `${card.title} ${card.line} ${card.date} ${shareSentence(card)}`],
    ["blink", `${blink.title} ${blink.description} ${blink.label}`],
  ];
}

describe("round 4 item 1: no template placeholders anywhere", () => {
  const replayNames = [
    "QRL",
    "Anthropic",
    "Bitcoin",
    "eth",
    "tsla",
    "usdc",
    "usdt",
    "wbtc",
    "F3sCvPfmh1oX1mxPCm2gS7ChTJ5F8mWJu1khwYXWem1w",
    "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe",
    "zzqxwarbecknotacoin",
  ];
  for (const q of replayNames)
    it(`replay ${q}`, async () => {
      const r = await check(q, { mode: "replay", snapshot: "2026-12-05" });
      for (const [where, text] of surfaces(q, r)) expect(`${where}: ${text}`).not.toMatch(PLACEHOLDER);
    });

  for (const [name, id, b, f] of [
    ["Gold", "gold", GOLD_BACKED, 1],
    ["Silver", "silver", ["kinesis-silver"], 0],
    ["Silver", "silver", [], 2],
  ] as const)
    it(`${name}: ${b.length} backed, ${f} funds`, async () => {
      const r = (await checkWith(commodity(name, id, [...b], f), id)) as CheckOk;
      for (const [where, text] of surfaces(id, r)) expect(`${where}: ${text}`).not.toMatch(PLACEHOLDER);
    });

  it("Gold reads as one sentence everywhere, and carries no Real badge on a 'not on Solana' headline", async () => {
    const r = (await checkWith(commodity("Gold", "gold", GOLD_BACKED, 1), "gold")) as CheckOk;
    const want = "Real gold isn't on Solana. These 7 tokens are backed by real gold";
    expect(r.headline.verdict).toBeNull();
    const d = new JSDOM(renderToStaticMarkup(<CheckView r={r} />)).window.document;
    expect(d.querySelector("h1")?.textContent?.replace(/\s+/g, " ")).toContain(want);
    expect(d.querySelector("#verdict-title [data-verdict], h1 [data-verdict]")).toBeNull();
    const card = cardFrom(r);
    expect(card.title).toBe(want);
    expect(blinkFrom("gold", card, "https://example.test").title).toBe(want);
    expect((apiJson(r).headline as { text: string }).text).toContain(want);
  });

  it("singular and plural forms read right at 1 and 0", async () => {
    const one = (await checkWith(commodity("Silver", "silver", ["kinesis-silver"], 0), "silver")) as CheckOk;
    expect(cardFrom(one).title).toBe("Real silver isn't on Solana. This token is backed by real silver");
    const funds = (await checkWith(commodity("Silver", "silver", [], 1), "silver")) as CheckOk;
    expect(cardFrom(funds).title).toBe("Real silver isn't on Solana. This tokenized fund holds real silver");
  });

  it("/tx and /wallet replay pages", async () => {
    const raw = JSON.parse(readFileSync(TX_FIXTURE, "utf8")).transactions as Record<string, { case: string }>;
    const src = await sourceFor({ mode: "replay", snapshot: "2026-12-05" });
    for (const sig of Object.keys(raw)) {
      const r = await txCheck(sig, { mode: "replay" }, (m) => checkWith(src, m));
      expect(textOf(renderToStaticMarkup(<TxView r={r} />))).not.toMatch(PLACEHOLDER);
    }
    const w = await walletCheck("AVAjXsW4bpuY4eGoysUXrtZrDBHxzV3YvHdZBv2QKYkL", src, new ReplayWalletReads());
    expect(textOf(renderToStaticMarkup(<WalletView r={w} />))).not.toMatch(PLACEHOLDER);
  });
});

/**
 * Every literal call site gives each var its template names. Keys reached only through a computed key
 * (`headline.${kind}`) are listed here on purpose and are covered by the rendering tests above, which throw on a
 * missing var under test.
 */
const DYNAMIC = new Set([
  "verdict.mapped_means_stock", "verdict.mapped_means_preipo", "verdict.mapped_means_etf", "verdict.mapped_means_commodity",
  "headline.mint_version", "headline.wrapped", "headline.wrapped_one", "headline.stock", "headline.stock_one", "headline.preipo",
  "headline.preipo_one", "headline.etf", "headline.etf_one", "headline.commodity", "headline.commodity_one",
  "hero.mapped_means_stock", "hero.mapped_means_preipo", "hero.mapped_means_etf", "hero.mapped_means_commodity",
  "headline.commodity_split", "headline.commodity_backed_only", "headline.commodity_funds_only", "headline.commodity_backed_one", "headline.commodity_funds_one", "line.copies_use_name",
  "line.copies_use_name_real", "hero.family", "hero.copies_real", "hero.unsure_one", "hero.unsure", "line.pages_read",
  "didyoumean.rule_stock_ticker", "note.coin_index", "count.line", "count.line_real", "reason.borrowed", "reason.borrowed_one",
  "reason.listed_version", "reason.listed_product", "copies.all_not_in_family", "tx.paid", "banner.replay", "banner.fallback",
  "banner.fallback_error", "warn.copy", "warn.real", "warn.unsure", "warn.other", "share.busiest", "share.busiest_liq",
  "share.when_replay", "share.when_live", "note.coins_count", "note.gt_page", "note.rpc", "note.rpc_method", "note.replay_file", "note.replay_coins",
  "note.replay_gt_search", "note.replay_lookup", "note.replay_other_capture_info", "note.replay_other_capture", "footer.data_by",
  "credit.short", "real.quote_match", "real.quote_differs", "ext.transfer_fee", "ext.t22_has", "truth.holders", "truth.holders_few", "biggest.line", "biggest.line_unread",
]);

describe("round 4 item 1: every template var has a value at its call sites", () => {
  const dict = en as Record<string, string>;
  const sites = callSites();

  it("each literal call site passes every var its template uses", () => {
    const bad = sites.filter((x) => x.given && varsOf(dict[x.key]).some((v) => !x.given!.includes(v)));
    expect(bad.map((b) => `${b.file}: ${b.key} gives ${b.given} needs ${varsOf(dict[b.key])}`)).toEqual([]);
  });

  it("a key with vars and no literal call site is on the reviewed list", () => {
    const named = new Set(sites.map((x) => x.key));
    const unseen = Object.keys(dict).filter((k) => !named.has(k) && varsOf(dict[k]).length);
    expect(unseen.filter((k) => !DYNAMIC.has(k))).toEqual([]);
  });
});
