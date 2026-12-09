import bs58 from "bs58";

/** Where a pasted address came from, so the page can say "You pasted a Birdeye link for ...". */
export type PastedFrom =
  | "plain"
  | "pumpfun"
  | "dexscreener"
  | "jupiter"
  | "birdeye"
  | "gmgn"
  | "photon"
  | "axiom"
  | "solscan-token"
  | "solscan-account"
  | "etherscan"
  | "url";

export type ParsedInput =
  | {
      kind: "text";
      text: string;
      /** a Solana transaction signature (or a Solscan tx link), not a token */
      tx?: boolean;
      /** a link from a site whose address part holds no token */
      link?: PastedFrom;
    }
  | { kind: "address"; address: string; from: PastedFrom }
  /** a DexScreener pair id as DexScreener writes it in its links: lowercased, so not a valid address as is */
  | { kind: "dexpair"; id: string; from: "dexscreener" }
  | { kind: "evm"; address: string; from: PastedFrom };

const B58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const EVM = /^0x[0-9a-fA-F]{40}$/;
const WSOL = "So11111111111111111111111111111111111111112";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export function isSolanaAddress(s: string): boolean {
  if (!B58.test(s)) return false;
  try {
    return bs58.decode(s).length === 32;
  } catch {
    return false;
  }
}

/** A Solana transaction signature: base58 that decodes to 64 bytes. */
export function isSignature(s: string): boolean {
  if (!/^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(s)) return false;
  try {
    return bs58.decode(s).length === 64;
  } catch {
    return false;
  }
}

/**
 * A transaction to check: a bare signature, or a Solscan, Solana Explorer or SolanaFM tx link.
 * Returns the signature, or null.
 */
export function txSignature(raw: string): string | null {
  const s = raw.trim();
  if (isSignature(s)) return s;
  const m = s.match(/^(?:https?:\/\/)?(?:www\.)?(?:solscan\.io|explorer\.solana\.com|solana\.fm)\/tx\/([1-9A-HJ-NP-Za-km-z]{80,90})(?:[/?#].*)?$/i);
  return m && isSignature(m[1]) ? m[1] : null;
}

export function isEvmAddress(s: string): boolean {
  return EVM.test(s);
}

/** Path segments and query values, also split on "-" and "_" (Jupiter writes SOL-<mint>, GMGN <ref>_<mint>). */
function pieces(u: URL): string[] {
  const out: string[] = [];
  const add = (v: string) => {
    let d = v;
    try {
      d = decodeURIComponent(v);
    } catch {
      /* keep as is */
    }
    out.push(d.trim(), ...d.split(/[-_]/).map((x) => x.trim()));
  };
  // Jupiter: the token you are buying is the output side
  for (const k of ["outputMint", "address", "token", "mint", "ca", "inputMint"]) {
    const v = u.searchParams.get(k);
    if (v) add(v);
  }
  for (const p of u.pathname.split("/").filter(Boolean)) add(p);
  for (const v of u.searchParams.values()) add(v);
  return out;
}

function firstSolana(parts: string[]): string | null {
  const all = parts.filter(isSolanaAddress);
  // a swap link names two tokens; SOL and USDC are the side you pay with
  return all.find((a) => a !== WSOL && a !== USDC) ?? all[0] ?? null;
}

const HOSTS: Array<[RegExp, PastedFrom]> = [
  [/(^|\.)pump\.fun$/, "pumpfun"],
  [/(^|\.)dexscreener\.com$/, "dexscreener"],
  [/(^|\.)jup\.ag$/, "jupiter"],
  [/(^|\.)birdeye\.so$/, "birdeye"],
  [/(^|\.)gmgn\.ai$/, "gmgn"],
  [/(^|\.)tinyastro\.io$/, "photon"],
  [/(^|\.)axiom\.trade$/, "axiom"],
  [/(^|\.)solscan\.io$/, "solscan-token"],
  [/(^|\.)(etherscan\.io|basescan\.org|bscscan\.com|polygonscan\.com|arbiscan\.io|snowtrace\.io)$/, "etherscan"],
];

const LINKISH = /^(https?:\/\/|www\.)|^[a-z0-9-]+(\.[a-z0-9-]+)*\.(fun|com|ag|so|ai|io|trade|org)\//i;

/**
 * Accepts a name, a ticker or cashtag, a Solana mint or pool address, an EVM contract address,
 * or a link from pump.fun, DexScreener (token or pair), Jupiter, Birdeye, GMGN, Photon, Axiom or Solscan.
 */
export function parseInput(raw: string): ParsedInput {
  const s = raw.trim().replace(/^[＄]/, "$");
  if (isSolanaAddress(s)) return { kind: "address", address: s, from: "plain" };
  if (isEvmAddress(s)) return { kind: "evm", address: s, from: "plain" };
  if (isSignature(s)) return { kind: "text", text: s.slice(0, 80), tx: true };

  if (LINKISH.test(s)) {
    try {
      const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
      const host = u.hostname.replace(/^www\./, "").toLowerCase();
      let from: PastedFrom = HOSTS.find(([rx]) => rx.test(host))?.[1] ?? "url";
      if (from === "solscan-token" && !/^\/token\//.test(u.pathname)) from = "solscan-account";
      const parts = pieces(u);
      if (/^\/tx\//.test(u.pathname) || parts.some(isSignature)) return { kind: "text", text: s.slice(0, 80), tx: true };
      const sol = firstSolana(parts);
      if (sol) return { kind: "address", address: sol, from };
      const evm = parts.find(isEvmAddress);
      if (evm) return { kind: "evm", address: evm, from };
      if (from === "dexscreener") {
        // DexScreener lowercases pair addresses in its own links; its API still finds the pair
        const id = parts.find((p) => /^[1-9a-z]{32,44}$/.test(p) && /\d/.test(p));
        if (id) return { kind: "dexpair", id, from };
      }
      // a link that holds no token: say so, never search its words as a name
      return { kind: "text", text: s.slice(0, 80), link: from };
    } catch {
      /* fall through to text */
    }
  }
  // cashtags: "$QRL", "$qrl token"
  const tag = s.match(/^\$([\p{L}\p{N}._-]{1,20})(\s|$)/u);
  const text = tag ? tag[1] : s.replace(/^\$+/, "");
  return { kind: "text", text: text.slice(0, 80) };
}
