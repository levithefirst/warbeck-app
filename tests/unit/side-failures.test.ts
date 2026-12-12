import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/real-coin", () => ({ marketFacts: () => Promise.reject(new Error("gt down")) }));
vi.mock("@/lib/mint-facts", () => ({ readMintFacts: () => Promise.reject(new Error("rpc down")), extensionLines: () => [], programLine: () => null }));
vi.mock("@/lib/jupiter-quote", () => ({ buyOutputMint: () => Promise.reject(new Error("jup down")), sellQuote: () => Promise.reject(new Error("jup down")) }));

const { GET } = await import("@/app/api/side/[mint]/route");

describe("/api/side when every source fails", () => {
  it("answers 200 with a structured sell result and a plain note, not an error", async () => {
    const mint = "5p5FkzzevwFzWP4DojxtnK9VAXBsiyASWh2XUF3dpump";
    const res = await GET(new Request(`http://x/api/side/${mint}`), { params: Promise.resolve({ mint }) });
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.sell).toEqual({ ok: false, why: "error", url: null });
    expect(j.sellNote).toContain("$100");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
