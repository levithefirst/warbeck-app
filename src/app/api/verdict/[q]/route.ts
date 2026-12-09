import { API_HEADERS, verdictResponse } from "@/lib/verdict-route";

export async function GET(req: Request, { params }: { params: Promise<{ q: string }> }) {
  const { q } = await params;
  return verdictResponse(req, decodeURIComponent(q));
}

export function OPTIONS() {
  return new Response(null, { headers: API_HEADERS });
}
