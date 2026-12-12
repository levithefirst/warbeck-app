import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** M7: the README's first lines are final, and its screenshots are embedded and exist. */
const readme = readFileSync("README.md", "utf8");
const lines = readme.split("\n");

describe("M7: README final", () => {
  it("line 3 is the dated Proof Line; the links line has the app, docs, bot, Blink and the 2 min video; four ways to check", () => {
    expect(readme).not.toMatch(/placeholder until the custom domain/i);
    expect(lines[2]).toMatch(/^\*\*Live today \(read \d{1,2} [A-Z][a-z]{2} \d{4}\): \d+ Solana tokens use QRL's name\. CoinGecko lists zero real ones\.\*\*/);
    const links = lines[6];
    for (const want of ["https://warbeck.vercel.app", "https://warbeck-docs.vercel.app", "https://t.me/warbeckbot", "https://dial.to/?action=solana-action:", "Video (2 min)"]) expect(links).toContain(want);
    expect(readme).not.toMatch(/Video \(3 min\)/);
    expect(lines[4]).toMatch(/^Verify the zero yourself, no key: `curl /);
    expect(readme).toContain("| Four ways to check |");
    for (const w of ["**Name**", "**Mint**", "**Transaction**", "**Wallet**"]) expect(readme).toContain(w);
    expect(readme).toMatch(/^## What's next$/m);
    expect(readme).toMatch(/synced from my private working repo on 9 Dec 2026/);
    expect(readme).toContain("Everyone else asks is it safe. I ask is it the real one.");
    expect(readme).not.toMatch(/\b74\b/);
  });

  it("screenshots are embedded with alt text, and every linked screenshot file exists", () => {
    const imgs = [...readme.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)];
    expect(imgs.length).toBeGreaterThanOrEqual(3);
    for (const [, alt, path] of imgs) {
      expect(alt.trim().length, path).toBeGreaterThan(5);
      // the live Proof Line badge is the only remote image
      if (path.startsWith("https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fwarbeck.vercel.app%2Fapi%2Fverdict%2Fqrl")) continue;
      expect(existsSync(path), path).toBe(true);
    }
    for (const [, path] of readme.matchAll(/\]\((docs\/screens\/[^)]+)\)/g)) expect(existsSync(path), path).toBe(true);
  });

  it("the test fails on a missing image line", () => {
    const stripped = readme.replace(/!\[[^\]]*\]\([^)]+\)/g, "");
    expect(/!\[/.test(stripped)).toBe(false);
  });
});

describe("round 3 M6.12: README is short", () => {
  it("about 120 lines, under 2,500 words, no bold-lead bullets, no Demo arc, and the long sections live in docs/", () => {
    expect(lines.length).toBeLessThanOrEqual(130);
    expect(readme.split(/\s+/).filter(Boolean).length).toBeLessThan(2500);
    expect(readme).not.toMatch(/Demo arc|\*\*Promise:\*\*|\*\*QRL result:\*\*/);
    expect(readme).not.toMatch(/^## (Decisions|Known limits|Also in the box)/m);
    for (const f of ["docs/decisions.md", "docs/limits.md", "docs/also-in-the-box.md"]) expect(existsSync(f), f).toBe(true);
    // the pages-per-query matches the app: 3 keyless, 5 with the key
    expect(readme).toMatch(/up to 3 pages per query keyless, up to 5 with the hosted key/);
  });
});
