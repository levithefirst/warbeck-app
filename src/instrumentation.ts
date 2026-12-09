/**
 * Runs once when a server instance starts. Primes the two big lists so the first visitor after a deploy does
 * not pay for them: the bundled coin map is parsed now (the proxy and every route share it on globalThis), and
 * the live coins/list starts loading in the background through the same single-flight every read waits on.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // WARBECK_DEBUG_STAGES=1: say when the event loop was held for more than 200 ms (sync work blocking every read)
  if (process.env.WARBECK_DEBUG_STAGES === "1") {
    let last = Date.now();
    setInterval(() => {
      const lag = Date.now() - last - 100;
      if (lag > 200) console.log(`[stage] event loop held ${lag} ms`);
      last = Date.now();
    }, 100).unref();
  }
  const { coinIndex } = await import("./lib/sources/coin-index");
  coinIndex();
  if (process.env.WARBECK_NO_PRIME === "1") return;
  const { LiveSource } = await import("./lib/sources/live");
  const src = new LiveSource();
  // not awaited: the instance is ready at once; a read that comes first joins this load
  src.coins().catch(() => {});
  src.rwas().catch(() => {});
}
