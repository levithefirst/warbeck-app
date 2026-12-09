import { describe, expect, it } from "vitest";
import { apiJson } from "@/lib/api";
import { check } from "@/lib/check";

/** S8: the JSON shape of /api/verdict, listed, with English text next to every reason, and no score field anywhere. */
const TOP = ["kind", "query", "mode", "asset", "headline", "complete", "state", "count", "atLeast", "stamp", "pagesText", "replay", "counts", "hero", "body", "real", "copies", "unsure", "readAt", "source", "receipts"];

function keysDeep(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => keysDeep(x, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (out.add(k), keysDeep(x, out));
  return out;
}

describe("S8: /api/verdict JSON", () => {
  it("has the documented top-level keys, and every token reason carries its text", async () => {
    const j = apiJson(await check("QRL", { mode: "replay" })) as Record<string, unknown> & { copies: Array<{ reasons: Array<{ key: string; text: string }> }>; source: Record<string, unknown> };
    for (const k of TOP) expect(Object.keys(j), k).toContain(k);
    expect(j.copies.length).toBeGreaterThan(0);
    for (const c of j.copies) for (const r of c.reasons) expect(r.text, r.key).toMatch(/\w/);
    expect(j.source).toMatchObject({ mode: "replay", replay: true });
    expect(typeof j.readAt).toBe("string");
  });

  it("no score, health or organic field anywhere in the JSON", async () => {
    for (const q of ["QRL", "Anthropic", "USDC"]) {
      const keys = [...keysDeep(apiJson(await check(q, { mode: "replay" })))];
      expect(keys.filter((k) => /score|organic|health|risk|safety/i.test(k)), q).toEqual([]);
    }
  });
});
