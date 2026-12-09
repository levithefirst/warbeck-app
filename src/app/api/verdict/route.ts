import { API_HEADERS, verdictResponse } from "@/lib/verdict-route";

/** The same answer as /api/verdict/{q}, for clients that prefer a query string: /api/verdict?q=QRL */
export async function GET(req: Request) {
  return verdictResponse(req, new URL(req.url).searchParams.get("q"));
}

export function OPTIONS() {
  return new Response(null, { headers: API_HEADERS });
}
