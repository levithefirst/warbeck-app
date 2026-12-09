import { READ_CACHE } from "@/lib/og";
import { renderCard } from "@/lib/og";

/** The share card at a path ending in .png (/card/qrl.png), for unfurlers that want an image extension. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const name = decodeURIComponent(file);
  if (!/\.png$/i.test(name)) return new Response("Not found", { status: 404 });
  const img = await renderCard(name.replace(/\.png$/i, ""));
  img.headers.set("Cache-Control", READ_CACHE);
  img.headers.set("Access-Control-Allow-Origin", "*");
  return img;
}
