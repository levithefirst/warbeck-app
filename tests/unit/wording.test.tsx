import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { en } from "@/i18n/en";
import { DEMO_QUERIES, renderReplay } from "./render";

const EM_DASH = "\u2014";
/** Words the UI must never use. "fake" and "scam" are banned outright, so they can never appear without reasons. */
const BANNED: Array<[RegExp, string]> = [
  [/real cash/i, "real cash"],
  [/\bfake\b/i, "fake"],
  [/\bscams?\b/i, "scam"],
  [/\bscore\b/i, "score"],
  [/\brug(ged|s)?\b/i, "rug"],
  [/safe to buy/i, "safe to buy"],
  [/\b\d{1,3}\s*\/\s*100\b|out of 100/i, "score out of 100"],
];

/**
 * The only uses of the banned words the final brief asked for, word for word: the Copy verdict's lead, the
 * namesake line, and the stock headline's "track the price". Anywhere else the words stay banned.
 */
const ALLOWED = [/Fake\. Don't buy it\./g, /a famous fake prince/g, /tokens? that tracks? the price/g];

function problems(text0: string): string[] {
  const out: string[] = [];
  if (text0.includes(EM_DASH)) out.push("em dash");
  const text = ALLOWED.reduce((s, rx) => s.replace(rx, ""), text0);
  for (const [rx, name] of BANNED) if (rx.test(text)) out.push(name);
  return out;
}

describe("wording lint", () => {
  it("dictionary strings", () => {
    const bad = Object.entries(en).flatMap(([k, v]) => problems(v).map((p) => `${k}: ${p}`));
    expect(bad).toEqual([]);
  });

  it("no em dashes anywhere in app source, README or video script", () => {
    const files = execSync("git ls-files -co --exclude-standard src README.md docs/notes/VIDEO-SCRIPT.md", { encoding: "utf8" }).split("\n").filter(Boolean);
    const bad = files.filter((f) => {
      try {
        return readFileSync(f, "utf8").includes(EM_DASH);
      } catch {
        return false;
      }
    });
    expect(bad).toEqual([]);
  });

  it("no banned words in UI source string literals", () => {
    const files = execSync("git ls-files -co --exclude-standard src", { encoding: "utf8" }).split("\n").filter((f) => /\.tsx?$/.test(f));
    const bad: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      for (const m of src.matchAll(/"([^"\n]*)"|`([^`]*)`|>([^<>{}\n]+)</g)) {
        const s = m[1] ?? m[2] ?? m[3] ?? "";
        for (const p of problems(s)) if (p !== "em dash") bad.push(`${f}: ${p} in "${s.slice(0, 60)}"`);
      }
    }
    expect(bad).toEqual([]);
  });

  for (const q of DEMO_QUERIES) {
    it(`rendered page is clean: ${q.slice(0, 32)}`, async () => {
      const { doc } = await renderReplay(q);
      expect(problems(doc.body.textContent ?? "")).toEqual([]);
    });
  }

  it("every Copy or Not sure badge has a reasons list next to it", async () => {
    for (const q of DEMO_QUERIES) {
      const { doc } = await renderReplay(q);
      for (const badge of Array.from<Element>(doc.querySelectorAll('[data-verdict="copy"], [data-verdict="unsure"]'))) {
        const card = badge.closest("article, section");
        expect(card?.querySelector("[data-reasons] li"), `${q}: badge without reasons`).toBeTruthy();
      }
    }
  });

  it("catches a banned phrase", () => {
    expect(problems(`pool holds real cash ${EM_DASH} 87/100`)).toEqual(["em dash", "real cash", "score out of 100"]);
    // the sanctioned lines pass; the word on its own does not
    expect(problems("Fake. Don't buy it.")).toEqual([]);
    expect(problems("This token is fake.")).toEqual(["fake"]);
  });
});

describe("S7: tokenized products are always called tokenized", () => {
  const strings = Object.entries(en as Record<string, string>);
  it("no 'stock or real-world asset' label, and no string says a stock 'tracks' anything", () => {
    for (const [k, v] of strings) {
      expect(v, k).not.toMatch(/stock or real-world asset/i);
      // the final brief's TSLA line says the tokens "track the price"; nothing else may say a stock tracks
      expect(v.replace(/tokens? that tracks? the price/, ""), k).not.toMatch(/\btracks?( them)?\b/i);
    }
  });
  it("every string about pre-IPO or ETF products says tokenized", () => {
    // a chip's one-word kind label names the asset itself, not a product
    for (const [k, v] of strings) if (/pre-IPO|\bETF\b/.test(v) && !k.endsWith("_short")) expect(v, k).toMatch(/tokenized/);
  });
  it("Anthropic's page never calls a mapped product Real without 'tokenized' in the same sentence", async () => {
    const { doc } = await renderReplay("Anthropic");
    const blocks = Array.from(doc.querySelectorAll("p, li, h1, h2")).map((e) => e.textContent ?? "");
    for (const b of blocks)
      for (const s of b.split(/(?<=[.!?])\s+/)) if (/\breal\b/i.test(s) && /Anthropic/.test(s) && /(xStock|Ondo|PreStocks|Backpack)/.test(s)) expect(s).toMatch(/tokenized/i);
    expect(doc.body.textContent).toContain("on Solana only as tokenized products");
  });
});
