import { describe, expect, it } from "vitest";
import { t } from "@/i18n";
import { shareProblems } from "../../scripts/share-rules.mjs";

/** Round 5 item 6: check-share.mjs accepted neither the commodity negative opening nor the card's still-reading line. */
const og = { t: "Gold on Solana", d: "Gold itself is not on Solana." };
const page = "Reasons and receipts: https://warbeck.vercel.app/gold";

describe("round 5: check-share rules", () => {
  it("a '<X> itself is not on Solana' Blink with no Real/Copy prefix passes", () => {
    const head = t("headline.commodity_split", { name: "Gold", lname: "gold", b: 6, f: 1, n: 7 });
    const b = { title: head, label: "Wrapped versions only", description: `${head} Read 7 Dec 2026, 07:23 WAT. A read-only verdict, there is nothing to sign. ${page}` };
    expect(shareProblems(b, og.t, og.d)).toEqual([]);
  });

  it("the early card line (verdict, then 'open the page for the copy count') passes without a time", () => {
    const b = { title: "Real: Tether is on Solana", label: "Verdict: Real", description: `Real: ${t("share.card_line_still_reading")} ${page}` };
    expect(shareProblems(b, og.t, og.d)).toEqual([]);
  });

  it("still fails a Blink with no verdict sentence, no time, or At least 0", () => {
    expect(shareProblems({ title: "x", label: "Verdict: Real", description: "Tether. Read 7 Dec 2026, 07:23 WAT." }, og.t, og.d)).toContain("no verdict sentence");
    expect(shareProblems({ title: "x", label: "Verdict: Copy", description: "Copy: this mint is a copy." }, og.t, og.d)).toContain("no time in Blink");
    expect(shareProblems({ title: "x", label: "Verdict: Copy", description: "Copy: At least 0 copies, read 7 Dec 2026, 07:23 WAT." }, og.t, og.d)).toContain("At least 0");
    // "not on Solana" alone is not the negative opening: it needs the asset name before "itself"
    expect(shareProblems({ title: "x", label: "Verdict: Real", description: " itself is not on Solana. 7 Dec 2026, 07:23 WAT" }, og.t, og.d)).toContain("no verdict sentence");
  });
});
