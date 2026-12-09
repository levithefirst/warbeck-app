/** Example queries offered as "Try:" chips. Replay offers only what it recorded. */
export const TRY_LIVE = ["QRL", "Anthropic", "USDC", "SOL", "TSLA"];
export const TRY_REPLAY = ["QRL", "Anthropic", "USDC"];

export function tryList(mode: "live" | "replay"): string[] {
  return mode === "replay" ? TRY_REPLAY : TRY_LIVE;
}
