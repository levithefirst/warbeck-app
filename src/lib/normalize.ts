/**
 * Letters from other scripts that look like Latin ones, as [Latin, script]. Fullwidth forms are
 * handled by NFKC. Used to fold a name before matching, and to say which letters were swapped.
 */
const CONFUSABLES: Record<string, [string, string]> = {};
const add = (script: string, pairs: string) => {
  for (const pair of pairs.split(" ")) CONFUSABLES[pair[0]] = [pair[1], script];
};
add("Cyrillic", "аa вb сc еe һh іi јj кk мm нh оo рp тt уy хx ѕs ԁd ԛq ԝw үy ӏl АA ВB СC ЕE НH ІI ЈJ КK МM ОO РP ТT ХX ЅS ԚQ ԜW ҮY");
add("Greek", "αa βb εe ιi κk νv οo ρp τt υu χx ΑA ΒB ΕE ΖZ ΗH ΙI ΚK ΜM ΝN ΟO ΡP ΤT ΥY ΧX");
add("Armenian", "օo սu հh ոn զq ցg ԼL ՍU ՕO");
add("Cherokee", "ᎪA ᏴB ᏟC ᎬE ᎻH ᏆI ᏦK ᎷM ᏢP ᏚS ᎢT ᏔW ᏃZ ᏞL ᎡR ᎠD ᏀG ᏙV");
add("Latin Extended", "ɑa ɡg ɩi ıi ɪi ʏy ᴀa ʙb ᴄc ᴅd ᴇe ɢg ʜh ᴊj ᴋk ʟl ᴍm ɴn ᴏo ᴘp ʀr ꜱs ᴛt ᴜu ᴠv ᴡw ᴢz øo łl đd ħh ƒf ʋv ƙk ƶz");

// zero-width and joiner characters, direction marks and controls, variation selectors, tag characters, blank fillers
const INVISIBLE = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u2800\u3164\uFE00-\uFE0F\uFEFF\uFFA0\u{E0000}-\u{E007F}\u{1D173}-\u{1D17A}]/gu;
const ODD_SPACE = /[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g;

/** The lookalike letters in a string, in order, once each. */
export function lookalikes(s: string | null | undefined): Array<{ ch: string; latin: string; script: string }> {
  const seen = new Set<string>();
  const out: Array<{ ch: string; latin: string; script: string }> = [];
  // Roman numerals and mathematical letters become plain letters under NFKC: catch them before it, as evidence
  for (const ch of s ?? "") {
    const cp = ch.codePointAt(0)!;
    const script = cp >= 0x2160 && cp <= 0x217f ? "Roman numeral" : cp >= 0x1d400 && cp <= 0x1d7ff ? "Mathematical" : null;
    const latin = ch.normalize("NFKC");
    if (script && /^[A-Za-z]$/.test(latin) && !seen.has(ch)) {
      seen.add(ch);
      out.push({ ch, latin, script });
    }
  }
  for (const ch of (s ?? "").normalize("NFKC")) {
    const hit = CONFUSABLES[ch];
    if (hit && !seen.has(ch)) {
      seen.add(ch);
      out.push({ ch, latin: hit[0], script: hit[1] });
    }
  }
  return out;
}

/** True when a name spreads single letters out with spaces ("Q R L"), often with hair spaces. */
export function spacedLetters(s: string | null | undefined): boolean {
  const v = (s ?? "").normalize("NFKC").replace(INVISIBLE, "").replace(ODD_SPACE, " ");
  return /(^|\s)[\p{L}\p{N}](\s+[\p{L}\p{N}]){2,}(?=\s|$)/u.test(v);
}

/** NFKC, drop invisible characters, plain spaces, lookalike letters to Latin, "Q R L" to "QRL". */
export function fold(s: string | null | undefined): string {
  let v = (s ?? "").normalize("NFKC").replace(INVISIBLE, "").replace(ODD_SPACE, " ");
  v = Array.from(v, (ch) => CONFUSABLES[ch]?.[0] ?? ch).join("");
  return v.replace(/(^|\s)([\p{L}\p{N}](?:\s+[\p{L}\p{N}]){2,})(?=\s|$)/gu, (_, pre: string, run: string) => pre + run.replace(/\s+/g, ""));
}

/**
 * Memo for pure string work done on every one of CoinGecko's ~17k names on each read. Without it, ten cold
 * reads at once held the event loop for seconds (round 4 item 5). Bounded: cleared past MEMO_MAX entries.
 */
export const MEMO_MAX = 200_000;
export function memo<T>(fn: (s: string) => T): (s: string) => T {
  const m = new Map<string, T>();
  return (s: string) => {
    let v = m.get(s);
    if (v === undefined && !m.has(s)) {
      if (m.size >= MEMO_MAX) m.clear();
      v = fn(s);
      m.set(s, v);
    }
    return v as T;
  };
}

const normMemo = memo(normUncached);
const symMemo = memo((s: string) => fold(s).trim().replace(/^\$/, "").toLowerCase());

/** Lowercase, fold lookalikes, strip accents and punctuation, collapse spaces. */
export function norm(s: string | null | undefined): string {
  return normMemo(s ?? "");
}

function normUncached(s: string): string {
  return fold(s)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Ticker form: lowercase, no leading $, no spaces. */
export function normSymbol(s: string | null | undefined): string {
  return symMemo(s ?? "");
}

/** True when `needle` appears in `hay` as whole words (both normalised). */
export function containsWords(hay: string, needle: string): boolean {
  const h = ` ${norm(hay)} `;
  const n = norm(needle);
  if (!n) return false;
  return h.includes(` ${n} `);
}

export function shortAddr(a: string, head = 8): string {
  return a.length > head ? `${a.slice(0, head)}` : a;
}

/** Cache-key form of a query: addresses as typed, text with no $ and folded case. */
export function normalizeQuery(q: string): string {
  const s = q.trim();
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return s;
  return norm(s.replace(/^\$+/, "")) || s.toLowerCase();
}
