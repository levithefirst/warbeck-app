import { ACTION_HEADERS, ACTIONS_JSON } from "@/lib/blink";

export function GET() {
  return Response.json(ACTIONS_JSON, { headers: ACTION_HEADERS });
}

export function OPTIONS() {
  return new Response(null, { headers: ACTION_HEADERS });
}
