import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadInput } from "@/components/BadInput";
import { Shell } from "@/components/Shell";
import { defaultDataMode } from "@/lib/config";

export const metadata: Metadata = { title: "Not a valid address · warbeck", robots: { index: false } };

/**
 * Where proxy.ts sends a /tx/{not a signature} or /wallet/{not an address} request, with HTTP status 404.
 * The loading screen would otherwise send a 200 before a page could call notFound(), so the status is set there.
 */
export default async function BadPage({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (kind !== "tx" && kind !== "wallet") notFound();
  return (
    <Shell query="" mode={defaultDataMode()} snapshot="" windowTitle="404" chip="none">
      <BadInput kind={kind} />
    </Shell>
  );
}
