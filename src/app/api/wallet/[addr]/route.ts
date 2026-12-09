import { t } from "@/i18n";
import { publicReceipt } from "@/lib/api";
import { isSolanaAddress } from "@/lib/input";
import { resolveMode } from "@/lib/mode";
import { sourceFor } from "@/lib/snapshot";
import { API_HEADERS } from "@/lib/verdict-route";
import { LiveWalletReads, ReplayWalletReads, walletCheck, type WalletRow } from "@/lib/wallet";

const say = (rows: WalletRow[]) => rows.map((r) => ({ ...r, reasons: r.reasons.map((x) => ({ ...x, text: t(x.key, x.vars ?? {}) })) }));

/** GET /api/wallet/{address}: the copies, real ones and Not sure in a wallet, with receipts. Read-only. */
export async function GET(req: Request, { params }: { params: Promise<{ addr: string }> }) {
  const { addr: raw } = await params;
  const addr = decodeURIComponent(raw).trim();
  if (!isSolanaAddress(addr)) return Response.json({ error: "not_a_solana_address" }, { status: 400, headers: API_HEADERS });
  const { mode, snapshot } = await resolveMode(Object.fromEntries(new URL(req.url).searchParams));
  const r = await walletCheck(addr, await sourceFor({ mode, snapshot }), mode === "replay" ? new ReplayWalletReads() : new LiveWalletReads());
  const receipts = r.receipts.map(publicReceipt);
  if (r.kind !== "wallet") return Response.json({ ...r, receipts }, { status: r.kind === "unavailable" && r.why === "error" ? 503 : 200, headers: API_HEADERS });
  return Response.json(
    { ...r, copies: say(r.copies), real: say(r.real), unsure: say(r.unsure), pnl: { status: "needs_hosted_key", text: t("wallet.pnl_needs_key") }, receipts },
    { headers: { ...API_HEADERS, "Cache-Control": "public, s-maxage=60" } },
  );
}

export function OPTIONS() {
  return new Response(null, { headers: API_HEADERS });
}
