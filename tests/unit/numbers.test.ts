import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { check, type CheckOk } from "@/lib/check";
import { price, watNaive } from "@/lib/format";

/**
 * R15: every copy count, rank, price and capture time written in README.md and VIDEO-SCRIPT.md
 * matches the default replay capture, or sits on a line labelled "3 Dec" (the older capture).
 */
interface Facts {
  stamps: Set<string>;
  counts: Set<number>;
  ranks: Set<number>;
  prices: Set<string>;
}

async function facts(): Promise<Facts> {
  const f: Facts = { stamps: new Set(), counts: new Set(), ranks: new Set(), prices: new Set() };
  for (const q of ["QRL", "Anthropic", "USDC"]) {
    const r = (await check(q, { mode: "replay" })) as CheckOk;
    if (r.snapshot) f.stamps.add(watNaive(r.snapshot.capturedAtWat));
    f.counts.add(r.counts.copyTokens);
    const m = r.asset.market;
    if (m?.rank != null) f.ranks.add(m.rank);
    if (m?.price != null) f.prices.add(price(m.price));
    for (const row of r.real) if (row.market?.price != null) f.prices.add(price(row.market.price));
  }
  return f;
}

/** Problems in one document: figures that do not come from the default capture. */
export function problems(text: string, f: Facts): string[] {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    if (/3 Dec/.test(line) && !/5 Dec|6 Dec/.test(line)) continue; // labelled as the older capture
    for (const m of line.matchAll(/\b(\d{1,2} Dec 2026, \d{2}:\d{2}) WAT/g)) if (!f.stamps.has(m[1])) out.push(`capture time "${m[1]}"`);
    for (const m of line.matchAll(/\b(?:at least |)(\d+) (?:other )?(?:Solana )?(?:tokens use the name|copies)\b/gi)) if (!f.counts.has(Number(m[1]))) out.push(`copy count ${m[1]}`);
    for (const m of line.matchAll(/(?:rank #?|#)(\d{1,5})\b/gi)) if (!f.ranks.has(Number(m[1]))) out.push(`rank ${m[1]}`);
    for (const m of line.matchAll(/\$\d[\d,]*(?:\.\d+)?\b/g)) if (!f.prices.has(m[0])) out.push(`price ${m[0]}`);
    if (/5,?032\.26/.test(line)) out.push("5,032.26 is never a live figure");
  }
  return out;
}

describe("R15: README and VIDEO-SCRIPT numbers match the default capture", () => {
  it("every written figure comes from the default capture", async () => {
    const f = await facts();
    for (const doc of ["README.md", "docs/notes/VIDEO-SCRIPT.md"]) expect(problems(readFileSync(doc, "utf8"), f), doc).toEqual([]);
  });

  it("changing a number in the README makes it fail", async () => {
    const f = await facts();
    const readme = readFileSync("README.md", "utf8");
    const stamp = [...f.stamps][0];
    expect(readme).toContain(stamp);
    const [h, m] = stamp.slice(-5).split(":").map(Number);
    const moved = readme.replace(stamp, `${stamp.slice(0, -5)}${String(h).padStart(2, "0")}:${String((m + 1) % 60).padStart(2, "0")}`);
    expect(problems(moved, f).length).toBeGreaterThan(0);
    expect(problems(`${readme}\nAt least 9999 Solana tokens use the name.`, f)).toContain("copy count 9999");
    expect(problems(`${readme}\nQRL trades at $123.45 today.`, f)).toContain("price $123.45");
  });
});
