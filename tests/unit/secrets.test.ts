import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const PATTERNS: Array<[RegExp, string]> = [
  [/\bCG-[A-Za-z0-9]{20,}\b/, "CoinGecko key"],
  [/x-cg-(pro|demo)-api-key["']?\s*[:=]\s*["'][A-Za-z0-9_-]{10,}["']/i, "CoinGecko key in header literal"],
  [/(api[_-]?key|secret|access[_-]?token|auth[_-]?token)\s*[:=]\s*["'][A-Za-z0-9_\-]{24,}["']/i, "key-like assignment"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key"],
  [/\bsk-(?:proj-|ant-)?[A-Za-z0-9]{32,}\b/, "secret key"],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}\b/, "GitHub token"],
  [/\[\s*(\d{1,3}\s*,\s*){63}\d{1,3}\s*\]/, "Solana keypair array"],
  [/api-key=[A-Za-z0-9-]{20,}/i, "RPC URL with key"],
];

function tracked(): string[] {
  return execSync("git ls-files -co --exclude-standard", { encoding: "utf8" }).split("\n").filter(Boolean);
}

describe("secrets", () => {
  it("no key-like strings in the repo", () => {
    const bad: string[] = [];
    for (const f of tracked()) {
      if (/\.(png|ico|jpg|jpeg|webp|gif)$/i.test(f) || f === "pnpm-lock.yaml") continue;
      let text: string;
      try {
        text = readFileSync(f, "utf8");
      } catch {
        continue;
      }
      for (const [rx, name] of PATTERNS) if (rx.test(text)) bad.push(`${f}: ${name}`);
    }
    expect(bad).toEqual([]);
  });

  it("no .env file is committed, and .env.example has empty values", () => {
    const envs = tracked().filter((f) => /(^|\/)\.env(\.|$)/.test(f));
    expect(envs.filter((f) => !f.endsWith(".env.example"))).toEqual([]);
    const example = readFileSync(".env.example", "utf8");
    for (const line of example.split("\n")) {
      if (!line.trim() || line.startsWith("#")) continue;
      expect(line, "values in .env.example must be empty").toMatch(/^[A-Z_]+=$/);
    }
  });
});
