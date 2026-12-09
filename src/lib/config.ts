/**
 * Runtime configuration. Every value is optional: the app must boot with no .env at all.
 * Keys are only ever sent as request headers from server code, never in URLs shown to users.
 */
export type DataMode = "live" | "replay";

export const PUBLIC_CG_BASE = "https://api.coingecko.com/api/v3";
export const PRO_CG_BASE = "https://pro-api.coingecko.com/api/v3";
export const GT_BASE = "https://api.geckoterminal.com/api/v2";
export const JUP_SEARCH = "https://lite-api.jup.ag/tokens/v2/search";
export const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";
/** Asked alongside the default when no SOLANA_RPC_URL is set: the first answer wins. Cloud hosts are throttled on the default. */
export const FALLBACK_RPC = "https://solana-rpc.publicnode.com";

function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() !== "" ? v.trim() : undefined;
}

export function coingeckoBase(): string {
  const explicit = env("COINGECKO_API_BASE");
  if (explicit) return explicit.replace(/\/$/, "");
  return PUBLIC_CG_BASE;
}

/**
 * Header for an optional key. A paid (Analyst/Pro) key goes to pro-api with x-cg-pro-api-key;
 * a Demo key stays on the public host with x-cg-demo-api-key. Picked by the base URL in use.
 */
export function coingeckoHeaders(): Record<string, string> {
  const key = env("COINGECKO_API_KEY");
  if (!key) return {};
  return coingeckoBase().includes("pro-api.") ? { "x-cg-pro-api-key": key } : { "x-cg-demo-api-key": key };
}

export function hasCoingeckoKey(): boolean {
  return Boolean(env("COINGECKO_API_KEY"));
}

/** A paid key on the pro host: unlocks a larger search budget and one extra onchain read. */
export function hasProKey(): boolean {
  return hasCoingeckoKey() && coingeckoBase().includes("pro-api.");
}

/** GeckoTerminal search pages per query: 3 keyless (the default, tested path), 5 with a paid key. */
export function pagesPerQuery(): number {
  return hasProKey() ? 5 : 3;
}

/**
 * Pool data base. Keyless: GeckoTerminal's public API. With a paid key on the pro host: CoinGecko's
 * onchain API, the same data on the same paths with a real rate limit (the shared public one is
 * throttled hard from cloud hosts). Receipts always show the public GeckoTerminal URL.
 */
export function gtBase(): string {
  return hasProKey() ? `${PRO_CG_BASE}/onchain` : GT_BASE;
}

export function gtHeaders(): Record<string, string> {
  return hasProKey() ? coingeckoHeaders() : {};
}

/** Public, keyless form of a URL we fetched with a key, so every receipt link opens for anyone. */
export function publicUrl(url: string): string {
  if (url.startsWith(`${PRO_CG_BASE}/onchain`)) return GT_BASE + url.slice(`${PRO_CG_BASE}/onchain`.length);
  if (url.startsWith(PRO_CG_BASE)) return PUBLIC_CG_BASE + url.slice(PRO_CG_BASE.length);
  return url;
}

/** Every RPC to ask: your own when SOLANA_RPC_URL is set, otherwise the two public ones. */
export function solanaRpcUrls(): string[] {
  const own = env("SOLANA_RPC_URL");
  return own ? [own] : [FALLBACK_RPC, DEFAULT_RPC];
}

export function solanaRpcUrl(): string {
  return env("SOLANA_RPC_URL") ?? DEFAULT_RPC;
}

/** RPC URL safe to print in receipts: strips query strings and paths that may carry a provider key. */
export function solanaRpcLabel(): string {
  const u = solanaRpcUrl();
  try {
    const p = new URL(u);
    return `${p.protocol}//${p.host}`;
  } catch {
    return "custom RPC";
  }
}

export function defaultDataMode(): DataMode {
  return env("DATA_MODE") === "replay" ? "replay" : "live";
}

export function siteUrl(): string {
  const v = env("NEXT_PUBLIC_SITE_URL");
  if (v) return v.replace(/\/$/, "");
  const vercel = env("VERCEL_PROJECT_PRODUCTION_URL") ?? env("VERCEL_URL");
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

/** Public repository link. Empty by default, so no link points at a private repo. */
export function repoUrl(): string | null {
  const v = env("NEXT_PUBLIC_REPO_URL");
  return v ? v.replace(/\/$/, "") : null;
}
