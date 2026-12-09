/**
 * The issuer allowlist. It goes by the mint, never by the name, so a token that copies an issuer's name
 * does not get in, and the answer for an issuer's own mint does not hang on Jupiter answering.
 */
import data from "@/data/issuer-mints.json";

export type IssuerMint =
  | { rule: "mint"; issuer: string; name: string; symbol: string }
  | { rule: "suffix"; issuer: string; suffix: string; matched: number; of: number };

const MINTS = data.mints as Record<string, { issuer: string; name: string; symbol: string }>;

export function issuerMint(mint: string): IssuerMint | null {
  const m = MINTS[mint];
  if (m) return { rule: "mint", issuer: m.issuer, name: m.name, symbol: m.symbol };
  for (const s of data.suffixes) {
    if (mint.length >= 32 && mint.endsWith(s.suffix)) return { rule: "suffix", issuer: s.issuer, suffix: s.suffix, matched: s.matched, of: s.of };
  }
  return null;
}
