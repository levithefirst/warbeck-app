import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { candidateVaults, decodeAccount, readQuoteSide, shownVsMeasured, WSOL, type GetMultiple } from "@/lib/reserves";

const rec = JSON.parse(readFileSync(path.join(process.cwd(), "fixtures/reserves/rpc-recorded.json"), "utf8"));
/** Replays recorded RPC answers; unknown keys answer null, like a real RPC for a non-account. */
const recorded: GetMultiple = async (keys, enc) =>
  keys.map((k) => (enc === "base64" ? rec.pool_accounts[k] ?? null : rec.parsed_accounts[k] ?? null));

describe("quote-side reserves reader", () => {
  it("finds the vault inside the pumpswap pool account", () => {
    const acc = decodeAccount(rec.pool_accounts["DPKWjcR4dL4XsUCk3oseHEnMcU9xpqiYzFniGHkG3R6E"])!;
    expect(candidateVaults(acc).hinted).toContain("8DYute52jcdhbXp6zycGXYAGyjoW8EPxBSJ3MrWhjWDR");
  });

  it("reads the labelled 3 Dec 939jtYn2 pool at about 5,032.26 SOL (within 1%)", async () => {
    const res = await readQuoteSide(
      [{ address: "DPKWjcR4dL4XsUCk3oseHEnMcU9xpqiYzFniGHkG3R6E", quoteMint: WSOL, baseMint: "939jtYn2sEZxoXW5Dmg2Y3NTDJUD9PqQr6DbyWLJpump" }],
      recorded,
    );
    const r = res.get("DPKWjcR4dL4XsUCk3oseHEnMcU9xpqiYzFniGHkG3R6E")!;
    expect(r.status).toBe("read");
    if (r.status !== "read") return;
    expect(Math.abs(r.amount - 5032.26) / 5032.26).toBeLessThan(0.01);
    expect(r.vault).toBe("8DYute52jcdhbXp6zycGXYAGyjoW8EPxBSJ3MrWhjWDR");
  });

  it("finds SOL on the base side when the pool stores it there (FgukSm3i pool)", async () => {
    const res = await readQuoteSide(
      [{ address: "2uXsNqPc6UcHg6V5q6EuDwKqWr49H31NX2ASxxwEhE1N", quoteMint: WSOL, baseMint: "FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx" }],
      recorded,
    );
    const r = res.get("2uXsNqPc6UcHg6V5q6EuDwKqWr49H31NX2ASxxwEhE1N")!;
    expect(r).toMatchObject({ status: "read", amount: 1e-9, vault: "9b8UTgNrTUpp3zwYmMcfaAkBKAALNc7aZHpjRJpU8c3g" });
  });

  it("reads a pump.fun bonding curve as lamports minus about 0.002 SOL rent", async () => {
    const res = await readQuoteSide([{ address: "2MZfT69MQ3Nujwhu6Rc5oa8WwdajxJfPihx97LawL4Cv", quoteMint: WSOL, baseMint: "8ehhvGzbc7N7eFa5MnrqdYQWBMBe4ttfSVMsK6JNpump" }], recorded);
    expect(res.get("2MZfT69MQ3Nujwhu6Rc5oa8WwdajxJfPihx97LawL4Cv")).toMatchObject({ status: "read", amount: 0, method: "curve" });
  });

  it("says not read, never a number, when the RPC fails", async () => {
    const res = await readQuoteSide([{ address: "DPKWjcR4dL4XsUCk3oseHEnMcU9xpqiYzFniGHkG3R6E", quoteMint: WSOL, baseMint: "x" }], async () => {
      throw new Error("429");
    });
    expect(res.get("DPKWjcR4dL4XsUCk3oseHEnMcU9xpqiYzFniGHkG3R6E")).toEqual({ status: "not_read", why: "error" });
  });

  it("flags shown vs measured when they diverge sharply", () => {
    expect(shownVsMeasured(670301, 5032.26 * 66.67)).toBe("ok");
    expect(shownVsMeasured(225577.93, 0.001)).toBe("disagree");
    expect(shownVsMeasured(0.007, 0)).toBe("ok");
  });
});
