import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { queryFromShare } from "@/lib/shared";

describe("R20: Android share-sheet target", () => {
  it("the manifest declares a GET share target on /paste, so a whole shared post is read", () => {
    const m = manifest();
    expect(m.name).toBe("warbeck");
    expect(m.start_url).toBe("/");
    expect(m.icons?.some((i) => i.sizes === "512x512" && i.type === "image/png")).toBe(true);
    expect(m.share_target).toEqual({ action: "/paste", method: "GET", params: { title: "title", text: "text", url: "url" } });
  });
  it("shared links and text become a check", () => {
    expect(queryFromShare({ q: "$QRL" })).toBe("$QRL");
    expect(queryFromShare({ url: "https://pump.fun/coin/939jtYn2sEZxoXW5Dmg2Y3NTDJUD9PqQr6DbyWLJpump", q: "look" })).toBe("https://pump.fun/coin/939jtYn2sEZxoXW5Dmg2Y3NTDJUD9PqQr6DbyWLJpump");
    expect(queryFromShare({ q: "Is this real? https://dexscreener.com/solana/abc123", title: "x" })).toBe("https://dexscreener.com/solana/abc123");
    expect(queryFromShare({})).toBeNull();
  });
});
