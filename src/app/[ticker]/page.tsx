import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { VerdictPage } from "@/components/VerdictPage";
import { txSignature } from "@/lib/input";
import { cardFor, shareSentence } from "@/lib/share";
import { tabTitle } from "@/lib/tab-title";

type Props = { params: Promise<{ ticker: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { ticker } = await params;
  const name = decodeURIComponent(ticker);
  // the share card's own sentence: the verdict, the count, one number and the read time (never a long wait).
  // With no verdict yet, a mint or pasted link shows as a short mint, never the whole link in capitals.
  const card = await cardFor(name).catch(() => null);
  const title = tabTitle(name, card);
  const description = card ? shareSentence(card) : undefined;
  return {
    title,
    description,
    alternates: { canonical: `/${ticker}` },
    openGraph: { title, description, siteName: "warbeck", type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function TickerPage({ params, searchParams }: Props) {
  const { ticker } = await params;
  const sig = txSignature(decodeURIComponent(ticker));
  if (sig) redirect(`/tx/${sig}`);
  return <VerdictPage query={decodeURIComponent(ticker)} sp={await searchParams} />;
}
