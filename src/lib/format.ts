const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** two decimals without trailing zeros: 16.10 reads 16.1, 2.00 reads 2 */
const trim2 = (x: number) => x.toFixed(2).replace(/\.?0+$/, "");

export function usd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "";
  const a = Math.abs(n);
  if (a >= 1e9) return `$${trim2(n / 1e9)}B`;
  if (a >= 1e6) return `$${trim2(n / 1e6)}M`;
  if (a >= 1e4) return `$${Math.round(n).toLocaleString("en-US")}`;
  if (a >= 1) return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (a === 0) return "$0";
  if (a >= 0.01) return `$${n.toFixed(2)}`;
  if (a >= 0.001) return `$${n.toFixed(3)}`;
  return "under $0.001";
}

export function price(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "";
  if (n >= 1) return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `$${plainDecimal(n, 3)}`;
}

/** A small number as plain decimals with sig significant digits ("0.0000000222"), never e-notation. */
export function plainDecimal(n: number, sig = 3): string {
  if (n === 0) return "0";
  const lead = Math.max(0, -Math.floor(Math.log10(Math.abs(n))) - 1);
  const s = n.toFixed(Math.min(100, lead + sig));
  if (!s.includes(".")) return s;
  let end = s.length;
  while (s[end - 1] === "0") end--;
  if (s[end - 1] === ".") end--;
  return s.slice(0, end);
}

export function pct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "";
  const s = n >= 0 ? "+" : "";
  return `${s}${n.toFixed(2)}%`;
}

/** Token amounts: 2 decimals at 1 or more, else every significant digit up to 9 decimals. */
export function amount(n: number): string {
  if (!Number.isFinite(n)) return "";
  if (n >= 1) return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (n === 0) return "0";
  return n.toFixed(9).replace(/0+$/, "").replace(/\.$/, "");
}

export function count(n: number): string {
  return n.toLocaleString("en-US");
}

/** "7 Mar 2026" in UTC. */
export function day(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "3 Dec 2026, 20:49" in West Africa Time (UTC+1, no DST). */
export function wat(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 3_600_000);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${hh}:${mm}`;
}

/** From a naive WAT fixture timestamp. */
export function watNaive(naive: string): string {
  const m = naive.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return naive;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}, ${m[4]}:${m[5]}`;
}

export function short(addr: string, n = 8): string {
  return addr.slice(0, n);
}

/** "6 Dec 2026, 14:05 WAT": a replay shows its capture time, a live read its fetch time. Lagos time, no DST. */
export function watStamp(iso: string | null | undefined, capturedAtWat?: string): string {
  const s = capturedAtWat ? watNaive(capturedAtWat) : wat(iso);
  return s ? `${s} WAT` : "";
}

const DEX_NAMES: Record<string, string> = {
  "pump-fun": "Pump.fun",
  pumpswap: "PumpSwap",
  raydium: "Raydium",
  "raydium-clmm": "Raydium CLMM",
  "raydium-cp": "Raydium CPMM",
  "raydium-launchlab": "Raydium LaunchLab",
  orca: "Orca",
  meteora: "Meteora",
  "meteora-damm-v2": "Meteora DAMM v2",
  "meteora-dlmm-pro": "Meteora DLMM Pro",
  "meteora-dbc": "Meteora DBC",
  manifest: "Manifest",
  "jup-lend-amm": "Jupiter Lend AMM",
  "pancakeswap-v3-solana": "PancakeSwap v3",
};

/** One casing for every exchange name: GeckoTerminal's dex id ("raydium-clmm") as people write it ("Raydium CLMM"). */
export function dexLabel(id: string): string {
  if (!id) return "";
  if (DEX_NAMES[id]) return DEX_NAMES[id];
  return id
    .split("-")
    .map((w) => (/^v\d+$/.test(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}
