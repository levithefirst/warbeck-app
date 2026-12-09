import { describe, expect, it, vi } from "vitest";
import { verdictResponse } from "@/lib/verdict-route";
import { isUnknownName } from "@/lib/known";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

/** Round 5 item 5: /api/verdict/<nonsense> answered 200 while the page answered 404. */
describe("round 5: the API 404s where the page does", () => {
  const call = (q: string) => verdictResponse(new Request(`http://localhost/api/verdict/${encodeURIComponent(q)}?mode=replay`), q);

  it("a nonsense name: 404, and the body is the same not-found answer", async () => {
    expect(isUnknownName("zzqqxxnotacoin")).toBe(true);
    const res = await call("zzqqxxnotacoin");
    expect(res.status).toBe(404);
    const j = (await res.json()) as { kind: string };
    expect(j.kind).toBe("nomatch");
  });

  it("a known name and a pasted link stay 200", async () => {
    expect((await call("QRL")).status).toBe(200);
    expect((await call("https://example.com/x")).status).toBe(200);
  });
});
