import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Round 4 item 7: a file read whose path the bundler cannot work out makes Turbopack trace the whole project
 * ("Dynamic filesystem access causes tracing of the whole project"). Every path built from process.cwd() in
 * server code must be made of string literals and UPPER_CASE constants only, so the trace stays inside the
 * folder it names. `pnpm verify` also runs scripts/build-clean.mjs, which fails on any build warning.
 */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

/** The argument text of every path.join(process.cwd(), ...) call. */
function cwdJoins(src: string): string[] {
  const out: string[] = [];
  const rx = /path\.join\(\s*process\.cwd\(\)\s*,/g;
  for (let m = rx.exec(src); m; m = rx.exec(src)) {
    let depth = 1;
    let i = m.index + m[0].length;
    const start = i;
    for (; i < src.length && depth > 0; i++) {
      if (src[i] === "(") depth++;
      else if (src[i] === ")") depth--;
    }
    out.push(src.slice(start, i - 1));
  }
  return out;
}

const STATIC_ARG = /^\s*(?:"[^"]*"|'[^']*'|`[^`$]*`|[A-Z][A-Z0-9_]*)\s*$/;

describe("round 4 item 7: no build warning from file reads", () => {
  const src = files(path.join(process.cwd(), "src"));

  it("every path built from process.cwd() uses literals and constants only", () => {
    const bad: string[] = [];
    for (const f of src) {
      const text = readFileSync(f, "utf8");
      for (const args of cwdJoins(text)) {
        const parts = args.split(",").filter((a) => a.trim());
        if (!parts.every((a) => STATIC_ARG.test(a))) bad.push(`${path.relative(process.cwd(), f)}: path.join(process.cwd(), ${args.trim()})`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("no file read takes a path from a parameter", () => {
    const bad: string[] = [];
    for (const f of src) {
      const text = readFileSync(f, "utf8");
      // readFileSync(file ...) / readFile(file ...) with a lower-case identifier as the whole path
      for (const m of text.matchAll(/\breadFile(?:Sync)?\(\s*([a-z][A-Za-z0-9_]*)\s*[,)]/g)) bad.push(`${path.relative(process.cwd(), f)}: ${m[0]}`);
    }
    expect(bad).toEqual([]);
  });

  it("the scan catches the round 3 wallet read", () => {
    const old = 'this.f = JSON.parse(readFileSync(path.join(process.cwd(), file), "utf8"));';
    expect(cwdJoins(old).every((a) => a.split(",").every((x) => STATIC_ARG.test(x)))).toBe(false);
  });

  it("verify fails on a build warning", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
    expect(pkg.scripts.verify).toContain("scripts/build-clean.mjs");
    expect(readFileSync("scripts/build-clean.mjs", "utf8")).toMatch(/\\bwarning\\b/);
  });
});
