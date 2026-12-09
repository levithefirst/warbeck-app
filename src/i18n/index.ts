import { en, type Dict, type Key } from "./en";

export type Locale = "en";
const DICTS: Record<Locale, Dict> = { en };
export const LOCALES: Locale[] = ["en"];

export function dict(locale: Locale = "en"): Dict {
  return DICTS[locale] ?? en;
}

/** "{n:token|tokens}" picks the first form when n is 1, the second otherwise (0 included). */
const PLURAL = /\{(\w+):([^|{}]*)\|([^{}]*)\}/g;

export function plural(n: number, one: string, other: string): string {
  return n === 1 ? one : other;
}

/** Plain-string translation with {var} substitution and {var:one|other} plurals. */
export function t(key: Key | string, vars: Record<string, string | number> = {}, locale: Locale = "en"): string {
  const d = dict(locale) as Record<string, string>;
  const s = d[key] ?? (en as Record<string, string>)[key] ?? key;
  return s
    .replace(PLURAL, (_, k, one, other) => (k in vars ? plural(Number(String(vars[k]).replace(/,/g, "")), one, other) : other))
    .replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : missingVar(String(key), k)));
}

/**
 * A template var with no value. A test fails on it; a production page drops it rather than print "{name}".
 */
export function missingVar(key: string, name: string): string {
  if (process.env.NODE_ENV === "test" || process.env.WARBECK_STRICT_VARS === "1") throw new Error(`missing var {${name}} for ${key}`);
  return "";
}

/** Split a template into text and placeholders, so placeholders can be rendered as linked nodes. */
export function parts(key: Key | string, locale: Locale = "en"): Array<{ text: string } | { var: string } | { plural: string; one: string; other: string }> {
  const d = dict(locale) as Record<string, string>;
  const s = d[key] ?? key;
  const out: Array<{ text: string } | { var: string } | { plural: string; one: string; other: string }> = [];
  let last = 0;
  for (const m of s.matchAll(/\{(\w+)\}|\{(\w+):([^|{}]*)\|([^{}]*)\}/g)) {
    if (m.index! > last) out.push({ text: s.slice(last, m.index) });
    out.push(m[1] ? { var: m[1] } : { plural: m[2], one: m[3], other: m[4] });
    last = m.index! + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

export type { Key };
