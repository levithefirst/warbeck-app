import { OG_SIZE, renderCard } from "@/lib/og";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "warbeck: no real QRL on Solana";

export default async function Image() {
  return renderCard("QRL");
}
