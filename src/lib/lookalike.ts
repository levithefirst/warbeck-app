/**
 * Lookalike names: the tricks a copy plays with a famous name that the eye cannot see.
 * Hidden characters (zero-width, direction marks, fillers), letters from other alphabets that look Latin
 * (Cyrillic, Greek, Armenian, Cherokee, small capitals), full-width and styled letters, mixed alphabets in
 * one word, digits and letter pairs that pass for letters (S0lana, SoIana, Rnonero), and accents added to a
 * famous name. Evidence only: it is never a score and never says anything about intent.
 */
import { norm } from "./normalize";

export type MarkKind = "hidden" | "odd_space" | "other_script" | "mixed" | "fullwidth" | "styled" | "digit" | "swap" | "accent";

export interface Mark {
  /** UTF-16 index into the text returned by inspect() */
  i: number;
  len: number;
  ch: string;
  kind: MarkKind;
  /** the plain letter it passes for, when there is one */
  latin?: string;
  /** an alphabet name ("Cyrillic") or a short phrase for the letter's family */
  script?: string;
  /** what a hidden character is called */
  what?: string;
}

export interface Inspection {
  /** the text, composed (NFC): every index below points into this string */
  text: string;
  marks: Mark[];
}

/** Letters that look Latin: [plain letter, alphabet]. */
const TABLE: Record<string, [string, string]> = {};
const add = (script: string, pairs: string) => {
  for (const pair of pairs.split(" ")) TABLE[pair[0]] = [pair[1], script];
};
add("Cyrillic", "аa вb сc еe һh іi јj кk мm нh оo рp тt уy хx ѕs ԁd ԛq ԝw үy ӏl ѡw ԍg АA ВB СC ЕE НH ІI ЈJ КK МM ОO РP ТT ХX ЅS ԚQ ԜW ҮY ЗZ");
add("Greek", "αa βb εe ιi κk νv οo ρp τt υu χx ΑA ΒB ΕE ΖZ ΗH ΙI ΚK ΜM ΝN ΟO ΡP ΤT ΥY ΧX");
add("Armenian", "օo սu հh ոn զq ցg ԼL ՍU ՕO");
add("Cherokee", "ᎪA ᏴB ᏟC ᎬE ᎻH ᏆI ᏦK ᎷM ᏢP ᏚS ᎢT ᏔW ᏃZ ᏞL ᎡR ᎠD ᏀG ᏙV");
add("an extended Latin letter", "ɑa ɡg ɩi ıi ɪi ʏy ᴀa ʙb ᴄc ᴅd ᴇe ɢg ʜh ᴊj ᴋk ʟl ᴍm ɴn ᴏo ᴘp ʀr ꜱs ᴛt ᴜu ᴠv ᴡw ᴢz øo łl đd ħh ƒf ʋv ƙk ƶz");

const HIDDEN = /^[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u2800\u3164\uFE00-\uFE0F\uFEFF\uFFA0\u{E0000}-\u{E007F}\u{1D173}-\u{1D17A}]$/u;
const ODD_SPACE = /^[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]$/;

const HIDDEN_NAMES: Array<[RegExp, string]> = [
  [/^\u200B$/, "zero-width space"],
  [/^\u200C$/, "zero-width non-joiner"],
  [/^\u200D$/, "zero-width joiner"],
  [/^\u2060$/, "word joiner"],
  [/^\uFEFF$/, "zero-width no-break space"],
  [/^\u00AD$/, "soft hyphen"],
  [/^[\u200E\u200F\u061C]$/, "text-direction mark"],
  [/^[\u202A-\u202E\u2066-\u2069]$/, "text-direction control"],
  [/^[\uFE00-\uFE0F\u180B-\u180F]$/u, "variation selector"],
  [/^[\u{E0000}-\u{E007F}]$/u, "tag character"],
  [/^[\u115F\u1160\u3164\uFFA0]$/, "blank filler"],
  [/^\u2800$/, "blank braille pattern"],
  [/^\u034F$/, "combining grapheme joiner"],
];
const hiddenName = (ch: string) => HIDDEN_NAMES.find(([re]) => re.test(ch))?.[1] ?? "invisible character";

const SCRIPTS: Array<[string, RegExp]> = [
  ["Cyrillic", /\p{Script=Cyrillic}/u],
  ["Greek", /\p{Script=Greek}/u],
  ["Armenian", /\p{Script=Armenian}/u],
  ["Cherokee", /\p{Script=Cherokee}/u],
  ["Coptic", /\p{Script=Coptic}/u],
];
const scriptOf = (ch: string): string | null => SCRIPTS.find(([, re]) => re.test(ch))?.[0] ?? null;
const isLatinLetter = (ch: string) => /\p{Script=Latin}/u.test(ch) && /\p{L}/u.test(ch);
const isWordChar = (ch: string) => HIDDEN.test(ch) || /[\p{L}\p{N}\p{M}]/u.test(ch);

/**
 * What a name looks like once the eye is done with it: folded, lowercase, with the pairs and digits that
 * pass for letters collapsed (0 and o, 1 I l and i, 5 and s, 3 and e, rn and m, vv and w). Two names with the
 * same skeleton look the same on a screen even when their characters differ.
 */
const skelMemo = new Map<string, string>();
export function skeleton(s: string | null | undefined): string {
  const key = s ?? "";
  const hit = skelMemo.get(key);
  if (hit !== undefined) return hit;
  const v = norm(key)
    .replace(/\s+/g, "")
    .replace(/rn/g, "m")
    .replace(/vv/g, "w")
    .replace(/[1il]/g, "l")
    .replace(/0/g, "o")
    .replace(/5/g, "s")
    .replace(/3/g, "e");
  if (skelMemo.size > 200_000) skelMemo.clear();
  skelMemo.set(key, v);
  return v;
}

/** True when a and b look alike only because of such swaps: their letters differ, their skeletons do not. */
export function looksLikeOnly(a: string, b: string): boolean {
  const sa = skeleton(a);
  return sa.length >= 3 && sa === skeleton(b) && norm(a).replace(/\s+/g, "") !== norm(b).replace(/\s+/g, "");
}

/**
 * Every odd character in a name. With no claims: only what is odd on its own (hidden characters, odd spaces,
 * full-width and styled letters, and other-alphabet letters mixed into a Latin word). With claims, the famous
 * names and tickers the token is using: also whole-word lookalike letters, added accents, and swapped digits.
 */
export function inspect(input: string | null | undefined, claims?: string[]): Inspection {
  const text = (input ?? "").normalize("NFC");
  const items: Array<{ i: number; ch: string }> = [];
  let at = 0;
  for (const ch of Array.from(text)) {
    items.push({ i: at, ch });
    at += ch.length;
  }
  const claimed = !!claims?.length;
  const claimText = (claims ?? []).join(" ").normalize("NFC");
  const marks: Mark[] = [];
  let w = 0;
  while (w < items.length) {
    if (!isWordChar(items[w].ch)) {
      if (ODD_SPACE.test(items[w].ch)) marks.push({ i: items[w].i, len: items[w].ch.length, ch: items[w].ch, kind: "odd_space", what: "odd space" });
      w++;
      continue;
    }
    let e = w;
    while (e < items.length && isWordChar(items[e].ch)) e++;
    const word = items.slice(w, e);
    const visible = word.filter((x) => !HIDDEN.test(x.ch)).map((x) => x.ch).join("");
    const mixed = word.some((x) => isLatinLetter(x.ch)) && word.some((x) => scriptOf(x.ch));
    for (let k = 0; k < word.length; k++) {
      const { i, ch } = word[k];
      const base = { i, len: ch.length, ch };
      if (HIDDEN.test(ch)) {
        marks.push({ ...base, kind: "hidden", what: hiddenName(ch) });
        continue;
      }
      const cp = ch.codePointAt(0)!;
      if (cp >= 0xff10 && cp <= 0xff5a && /[\p{L}\p{N}]/u.test(ch)) {
        marks.push({ ...base, kind: "fullwidth", latin: ch.normalize("NFKC") });
        continue;
      }
      if (cp > 127) {
        const nk = ch.normalize("NFKC");
        if (nk !== ch && /^[A-Za-z]+$/.test(nk)) {
          marks.push({ ...base, kind: "styled", latin: nk });
          continue;
        }
      }
      const tab = TABLE[ch];
      if (tab && (mixed || claimed)) {
        marks.push({ ...base, kind: "other_script", latin: tab[0], script: tab[1] });
        continue;
      }
      const sc = scriptOf(ch);
      if (sc && mixed && /\p{L}/u.test(ch)) {
        marks.push({ ...base, kind: "mixed", script: sc });
        continue;
      }
      if (!claimed) continue;
      // an accent the famous name does not have: a combining mark on the previous letter, or a composed letter
      if (/\p{M}/u.test(ch)) {
        const prev = marks[marks.length - 1];
        const baseItem = word[k - 1];
        if (baseItem && isLatinLetter(baseItem.ch) && !claimText.includes(baseItem.ch + ch)) {
          if (prev && prev.kind === "accent" && prev.i + prev.len === i) {
            prev.len += ch.length;
            prev.ch += ch;
          } else marks.push({ i: baseItem.i, len: baseItem.ch.length + ch.length, ch: baseItem.ch + ch, kind: "accent", latin: baseItem.ch });
        }
        continue;
      }
      if (isLatinLetter(ch) && cp > 127) {
        const d = ch.normalize("NFD");
        if (d.length > ch.length && /^[A-Za-z]$/.test(d[0]) && !claimText.includes(ch)) marks.push({ ...base, kind: "accent", latin: d[0] });
      }
    }
    // digits and letter pairs that pass for letters: only when the whole word then looks like a claim
    if (claimed && claims!.some((c) => looksLikeOnly(visible, c))) {
      const own = norm(visible).replace(/\s+/g, "");
      const claimN = claims!.map((c) => norm(c).replace(/\s+/g, ""));
      const letterAt = (k: number) => !!word[k] && /\p{L}/u.test(word[k].ch);
      const taken = (i: number) => marks.some((m) => m.i <= i && i < m.i + m.len);
      for (let k = 0; k < word.length; k++) {
        const { i, ch } = word[k];
        if (taken(i)) continue;
        if (/[0135]/.test(ch) && letterAt(k - 1) && letterAt(k + 1) && !claimText.includes(ch)) {
          const asI = claimN.some((c) => c.includes("i")) && !claimN.some((c) => c.includes("l"));
          marks.push({ i, len: 1, ch, kind: "digit", latin: ch === "0" ? "o" : ch === "1" ? (asI ? "i" : "l") : ch === "3" ? "e" : "s" });
        } else if (ch === "I" && /\p{Ll}/u.test(word[k - 1]?.ch ?? "") && /\p{Ll}/u.test(word[k + 1]?.ch ?? "")) {
          marks.push({ i, len: 1, ch, kind: "swap", latin: "l" });
        } else if ((ch.toLowerCase() === "r" && word[k + 1]?.ch.toLowerCase() === "n") || (ch.toLowerCase() === "v" && word[k + 1]?.ch.toLowerCase() === "v")) {
          const pair = (ch + word[k + 1].ch).toLowerCase();
          const more = own.split(pair).length - 1;
          const had = Math.max(...claimN.map((c) => c.split(pair).length - 1));
          if (more > had) {
            marks.push({ i, len: 2, ch: ch + word[k + 1].ch, kind: "swap", latin: pair === "rn" ? "m" : "w" });
            k++;
          }
        }
      }
    }
    w = e;
  }
  marks.sort((a, b) => a.i - b.i);
  return { text, marks };
}

/** The text split into plain runs and marked ones, for highlighting. */
export function segments(ins: Inspection): Array<{ text: string; mark?: Mark }> {
  const out: Array<{ text: string; mark?: Mark }> = [];
  let at = 0;
  for (const m of ins.marks) {
    if (m.i < at) continue;
    if (m.i > at) out.push({ text: ins.text.slice(at, m.i) });
    out.push({ text: ins.text.slice(m.i, m.i + m.len), mark: m });
    at = m.i + m.len;
  }
  if (at < ins.text.length) out.push({ text: ins.text.slice(at) });
  return out;
}

const isHiddenKind = (m: Mark) => m.kind === "hidden" || m.kind === "odd_space";
const vis = (s: string) => Array.from(s).filter((c) => !HIDDEN.test(c)).join("");

/** The visible word (no hidden characters) a mark sits in. */
function wordAround(ins: Inspection, m: Mark): string {
  const chars = Array.from(ins.text);
  let pos = 0;
  let idx = 0;
  for (; idx < chars.length; idx++) {
    if (pos >= m.i) break;
    pos += chars[idx].length;
  }
  let a = idx;
  let b = idx;
  while (a > 0 && isWordChar(chars[a - 1])) a--;
  const span = Array.from(m.ch).length;
  b = idx + span;
  while (b < chars.length && isWordChar(chars[b])) b++;
  return vis(chars.slice(a, b).join(""));
}

function visibleAround(ins: Inspection, m: Mark): string {
  const before = vis(ins.text.slice(0, m.i)).trimEnd();
  const after = vis(ins.text.slice(m.i + m.len)).trimStart();
  const tail = (s: string) => Array.from(s).slice(-4).join("");
  const head = (s: string) => Array.from(s).slice(0, 4).join("");
  if (!before && !after) return "on its own";
  if (!before) return `at the start, before '${head(after)}'`;
  if (!after) return `at the end, after '${tail(before)}'`;
  return `between '${tail(before)}' and '${head(after)}'`;
}

/** One plain sentence part for a mark. The first names the whole word it sits in; later ones stay short. */
export function describeMark(ins: Inspection, m: Mark, first = true): string {
  const q = `'${m.ch}'`;
  const inWord = first ? ` in '${wordAround(ins, m)}'` : "";
  switch (m.kind) {
    case "hidden":
      return `a hidden ${m.what} sits ${visibleAround(ins, m)}`;
    case "odd_space":
      return `an odd space character sits ${visibleAround(ins, m)}`;
    case "other_script":
      return `the ${q}${inWord} is ${m.script}`;
    case "mixed":
      return `the ${q}${inWord} is ${m.script}, mixed into a Latin word`;
    case "fullwidth":
      return `the ${q}${inWord} is a full-width letter`;
    case "styled":
      return `the ${q}${inWord} is a styled letter, not a plain '${m.latin}'`;
    case "digit":
      return `the ${q}${inWord} is a digit standing in for '${m.latin}'`;
    case "swap":
      return `the ${q}${inWord} is made to look like '${m.latin}'`;
    case "accent":
      return `the ${q}${inWord} adds an accent the real name does not have`;
  }
}

/** "2 lookalike letters and 1 invisible character" */
export function describeCounts(marks: Mark[]): string {
  const letters = marks.filter((m) => !isHiddenKind(m) && m.kind !== "accent").length;
  const hidden = marks.filter(isHiddenKind).length;
  const accents = marks.filter((m) => m.kind === "accent").length;
  const parts: string[] = [];
  if (letters) parts.push(letters === 1 ? "1 lookalike letter" : `${letters} lookalike letters`);
  if (hidden) parts.push(hidden === 1 ? "1 invisible character" : `${hidden} invisible characters`);
  if (accents) parts.push(accents === 1 ? "1 added accent" : `${accents} added accents`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : (parts[0] ?? "");
}

export interface LookalikeFinding {
  field: "name" | "symbol";
  /** the field as read (composed), for highlighting */
  text: string;
  marks: Mark[];
  /** the whole sentence */
  sentence: string;
}

/** The sentence for one field: "This name hides 2 lookalike letters: the 'а' in 'Solаna' is Cyrillic; ..." */
export function sentenceFor(field: "name" | "symbol", ins: Inspection): string {
  const shown = ins.marks.slice(0, 2).map((m, k) => describeMark(ins, m, k === 0));
  const more = ins.marks.length - shown.length;
  const noun = field === "name" ? "name" : "ticker";
  return `This ${noun} hides ${describeCounts(ins.marks)}: ${shown.join("; ")}${more > 0 ? `; and ${more} more` : ""}.`;
}

/** Findings for a token's name and ticker against the famous names it is using. */
export function lookalikeFindings(token: { name?: string | null; symbol?: string | null }, claims: string[]): LookalikeFinding[] {
  const out: LookalikeFinding[] = [];
  for (const [field, value] of [["name", token.name], ["symbol", token.symbol]] as const) {
    if (!value) continue;
    const ins = inspect(value, claims);
    if (ins.marks.length) out.push({ field, text: ins.text, marks: ins.marks, sentence: sentenceFor(field, ins) });
  }
  return out;
}
