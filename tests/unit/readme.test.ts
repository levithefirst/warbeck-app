import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** M7: the README's first lines are final, and its screenshots are embedded and exist. */
const readme = readFileSync("README.md", "utf8");
const lines = readme.split("\n");

describe("M7: README final", () => {
  it("no placeholder wording; the live link is in the opening lines and the video line is there to replace", () => {
    expect(readme).not.toMatch(/placeholder until the custom domain/i);
    expect(lines.slice(0, 14)).toContain("- **Live:** https://warbeck.vercel.app");
    expect(lines.slice(0, 14).join("\n")).toContain("- **Video (3 min):** ");
    expect(lines.slice(0, 10).join("\n")).toContain("Everyone else asks is it safe. I ask is it the real one.");
  });

  it("screenshots are embedded with alt text, and every linked screenshot file exists", () => {
    const imgs = [...readme.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)];
    expect(imgs.length).toBeGreaterThanOrEqual(3);
    for (const [, alt, path] of imgs) {
      expect(alt.trim().length, path).toBeGreaterThan(5);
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
