import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { en } from "@/i18n/en";

/** The {var} and {var:one|other} names a template uses. */
export function varsOf(template: string): string[] {
  return [...new Set([...template.matchAll(/\{(\w+)(?::[^{}]*)?\}/g)].map((m) => m[1]))];
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

/** Top-level keys of the object literal that starts at s[i] === "{". null if a spread makes it open-ended. */
function objectKeys(s: string, i: number): string[] | null {
  const keys: string[] = [];
  let depth = 0;
  let j = i;
  let atKey = true;
  let spread = false;
  while (j < s.length) {
    const c = s[j];
    if (c === '"' || c === "'" || c === "`") {
      const q = c;
      j++;
      while (j < s.length && s[j] !== q) j += s[j] === "\\" ? 2 : 1;
      j++;
      continue;
    }
    if (c === "{" || c === "(" || c === "[") {
      depth++;
      j++;
      if (depth === 1) atKey = true;
      continue;
    }
    if (c === "}" || c === ")" || c === "]") {
      depth--;
      j++;
      if (depth === 0) break;
      continue;
    }
    if (depth === 1 && c === ",") {
      atKey = true;
      j++;
      continue;
    }
    if (depth === 1 && atKey && /\S/.test(c)) {
      if (s.startsWith("...", j)) spread = true;
      const m = /^(?:"([\w]+)"|([A-Za-z_$][\w$]*))/.exec(s.slice(j));
      if (m) keys.push(m[1] ?? m[2]);
      atKey = false;
    }
    j++;
  }
  return spread ? null : keys;
}

export interface Site {
  file: string;
  key: string;
  given: string[] | null;
}

/** Every place in src that names a dictionary key literally and gives it vars in the same expression. */
export function callSites(root = "src"): Site[] {
  const out: Site[] = [];
  const patterns = [
    /\bt\(\s*"([\w.]+)"\s*(,\s*)?/g, // t("key", {...})
    /<T\s+k="([\w.]+)"\s*(v=\{)?/g, // <T k="key" v={{...}} />
    /\bkey:\s*"([\w.]+)",\s*(vars:\s*)?/g, // { key: "key", vars: {...} }
  ];
  for (const file of files(root)) {
    const s = readFileSync(file, "utf8");
    for (const re of patterns) {
      for (const m of s.matchAll(re)) {
        if (!(m[1] in en)) continue;
        const at = m.index! + m[0].length;
        out.push({ file, key: m[1], given: m[2] && s[at] === "{" ? objectKeys(s, at) : m[2] ? null : [] });
      }
    }
  }
  return out;
}
