/**
 * One shared read per asset. The page, the share card, the Blink and the JSON all call
 * snapshotFor(), so they show the same count from the same read.
 *
 * Cache: Next's data cache (shared across instances, stale-while-revalidate) when running
 * inside Next; a process-memory cache with the same rules otherwise (tests, scripts).
 * Partial reads (cut by the time budget, or a fallback to the recording) are never stored.
 * When a read is partial and an earlier full read exists, the full one is shown, marked lastFull.
 */
import { resetFlights } from "./sources/single-flight";
import {
  check,
  checkWith,
  composeMint,
  mintHead,
  readFocus,
  resolveTarget,
  SOFT_BUDGET_MS,
  type CheckOk,
  type CheckOpts,
  type CheckResult,
  type HeaderView,
  type MintHead,
  type MintStart,
  type Stage,
  type Target,
} from "./check";
import { parseInput } from "./input";
import { normalizeQuery } from "./normalize";
import type { DataSource } from "./sources/types";

/** How long a complete read is kept. WARBECK_CACHE_S overrides it (only to time a stale-while-revalidate check). */
export const REVALIDATE_S = Number(process.env.WARBECK_CACHE_S) > 0 ? Number(process.env.WARBECK_CACHE_S) : 900;
/** The code that built a result: the deploy's commit on Vercel, else the build id baked in by next.config. */
export function codeVersion(): string {
  return process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || process.env.WARBECK_BUILD_ID || "dev";
}
/** Cache namespace: results built by older code are never served after a deploy. */
export function cacheNamespace(): string {
  return `warbeck-snap-v2:${codeVersion()}`;
}

export interface PoolsProgress {
  pages: number;
  target: number;
  pools: number;
}

export interface Job {
  /** a pasted mint's own verdict, first; null for a name */
  lead: Promise<MintHead | null>;
  header: Promise<HeaderView | null>;
  pools: Promise<PoolsProgress | null>;
  full: Promise<CheckResult>;
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve(v: T): void;
}
function deferred<T>(): Deferred<T> {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

/* ---------- the cache layer ---------- */

class NoStore<T> extends Error {
  constructor(public value: T) {
    super("not stored");
  }
}

interface MemEntry {
  at: number;
  value: unknown;
}
const g = globalThis as unknown as { __wbSnap?: Map<string, MemEntry>; __wbSnapInflight?: Map<string, Promise<unknown>>; __wbLastFull?: Map<string, CheckOk> };
const mem = (g.__wbSnap ??= new Map());
const inflight = (g.__wbSnapInflight ??= new Map());
const lastFull = (g.__wbLastFull ??= new Map());
/**
 * The read this instance just made, the same object it writes to the shared cache. Next writes that cache at the
 * end of the request, so for a moment the next request on this instance would not see it; this bridges that gap.
 * Held SHORT_S at most, then the shared cache answers.
 */
const g2 = globalThis as unknown as { __wbBridge?: Map<string, { at: number; v: unknown }>; __wbNextInflight?: Map<string, Promise<unknown>> };
const bridge = (g2.__wbBridge ??= new Map());
const nextInflight = (g2.__wbNextInflight ??= new Map());

/** Test hook: forget everything cached in this process. */
export function resetSnapshots() {
  mem.clear();
  inflight.clear();
  lastFull.clear();
  bridge.clear();
  nextInflight.clear();
  jobs.clear();
  resetFlights();
}

function inNext() {
  return !!process.env.NEXT_RUNTIME && process.env.WARBECK_MEMORY_CACHE !== "1";
}

/** A read that is not complete (cut short, or a labelled fallback) is kept this long, so the next visitor is not made to wait again. */
export const SHORT_S = 60;

/**
 * Run fn once per key at a time. A complete result is kept REVALIDATE_S; anything else (store() false)
 * is kept SHORT_S, then read again. Both serve the old value while a fresh read runs behind it.
 */
async function cached<T>(key: string, fn: () => Promise<T>, store: (v: T) => boolean): Promise<T> {
  const once = (): Promise<T> => {
    const live = inflight.get(key) as Promise<T> | undefined;
    if (live) return live;
    const p = fn().finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  };
  if (inNext()) {
    const b = bridge.get(key);
    const bridged = b && Date.now() - b.at < SHORT_S * 1000 ? (b.v as T) : undefined;
    // only a complete read answers from the bridge; a cut-short one first lets the shared cache offer a complete
    // read, so a page on this instance never keeps showing "partial" while the API, elsewhere, shows complete
    if (bridged !== undefined && store(bridged)) return bridged;
    // one lookup per name at a time on this instance: the page, its metadata and the API share one answer
    const running = nextInflight.get(key) as Promise<T> | undefined;
    if (running) return running;
    const p = sharedRead(key, once, store, bridged).finally(() => nextInflight.delete(key));
    nextInflight.set(key, p);
    return p;
  }
  const hit = mem.get(key);
  if (hit) {
    const ttl = (store(hit.value as T) ? REVALIDATE_S : SHORT_S) * 1000;
    if (Date.now() - hit.at > ttl)
      // stale: serve it now, refresh behind it
      once()
        .then((v) => mem.set(key, { at: Date.now(), value: v }))
        .catch(() => {});
    return hit.value as T;
  }
  const v = await once();
  mem.set(key, { at: Date.now(), value: v });
  return v;
}

/**
 * unstable_cache writes are deferred to the end of the request (workStore.pendingRevalidates). A surface that
 * answers right after (parity fetches the page, then the API) would miss a write that has not landed and start a
 * second read. After a read made here, wait for its own write (matched by its key parts) to land before answering.
 * Only writes this request queued for these key parts are awaited, never a background refresh of a stale entry.
 */
export async function flushWrites(parts: string[]): Promise<void> {
  try {
    const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external");
    const pend = (workAsyncStorage.getStore() as { pendingRevalidates?: Record<string, Promise<unknown>> } | undefined)?.pendingRevalidates;
    if (!pend) return;
    const tail = `-${parts.join(",")}-[]`;
    await Promise.all(Object.entries(pend).filter(([k]) => k.endsWith(tail)).map(([, p]) => Promise.resolve(p).catch(() => {})));
  } catch {
    /* outside a Next request there is nothing deferred */
  }
}

/**
 * unstable_cache keys an entry by its callback's source text as well as by its key parts. This file is bundled
 * twice (route handlers, and the page's server render), each minified on its own, so the same callback had two
 * texts and the page and the API kept two separate stored reads: the page never saw the complete read the API
 * stored, and read again. A fixed text makes the key parts alone decide which entry is reached.
 */
export function fixedText<F extends (...a: never[]) => unknown>(label: string, fn: F): F {
  Object.defineProperty(fn, "toString", { value: () => `warbeck:${label}` });
  return fn;
}

async function sharedRead<T>(key: string, once: () => Promise<T>, store: (v: T) => boolean, bridged?: T): Promise<T> {
  const { unstable_cache } = await import("next/cache");
  // One stored read per name, shared by every instance and every surface (page, API, card, Blink). A complete
  // read is kept REVALIDATE_S and refreshed behind the old one, which keeps serving until the new one is
  // complete. Every read made in the last minute, complete or cut short, is also held in a per-minute "recent"
  // bucket that every surface looks at first: a read that finishes while another instance's read of the last
  // minute is there adopts that one, so two surfaces never show two reads. A cut-short read is shared 60 s from
  // when it was read, then read again. (unstable_cache does not cache a call nested in another, so none nest.)
  const W = SHORT_S * 1000;
  const minuteOf = (t: number) => Math.floor(t / W);
  const bucketParts = (kind: "c" | "p", m: number) => [cacheNamespace(), "recent", kind, key, String(m)];
  // one fixed callback text for both uses and every bundle, so all reach the same entry: with put null it only looks (throws on a miss)
  const bucket = (kind: "c" | "p", m: number, put: { at: number; v: T } | null) =>
    unstable_cache(
      fixedText("recent", async () => {
        if (!put) throw new NoStore(null);
        return put;
      }),
      bucketParts(kind, m),
      { revalidate: SHORT_S * 3, tags: ["warbeck"] },
    )() as Promise<{ at: number; v: T }>;
  const dbg = process.env.WARBECK_DEBUG_CACHE === "1" ? (what: string, at?: number) => console.log(`[cache] ${key} ${what} at=${at ? new Date(at).toISOString() : "-"}`) : () => {};
  /** The freshest read of the last minute held in the buckets: a complete one first, else a cut-short one. */
  const recent = async (kinds: Array<"c" | "p">) => {
    const now = Date.now();
    for (const kind of kinds)
      for (const m of [minuteOf(now), minuteOf(now) - 1]) {
        const b = await bucket(kind, m, null).catch(() => null);
        if (b && now - b.at < W) return { kind, b };
      }
    return null;
  };
  /** Hold a read made here in its minute's bucket, unless another instance's read got there first: then use that. */
  const share = async (kind: "c" | "p", s: { at: number; v: T }) => {
    const other = await recent(kind === "c" ? ["c"] : ["c", "p"]);
    if (other) {
      dbg(`adopt-${other.kind}`, other.b.at);
      return other.b;
    }
    const m = minuteOf(s.at);
    const held = await bucket(kind, m, s).catch(() => s);
    await flushWrites(bucketParts(kind, m));
    dbg(held === s ? `held-${kind}` : `adopt-${kind}`, held.at);
    return held;
  };

  let made: { at: number; v: T } | null = null;
  const storedParts = [cacheNamespace(), "read", key];
  // one fixed callback text for both uses and every bundle, so all reach the same entry: with look set it never starts a read
  const storedCall = (look: boolean) =>
    unstable_cache(
      fixedText("read", async () => {
        if (look) throw new NoStore(null);
        const s = { at: Date.now(), v: await once() };
        if (!store(s.v)) throw new NoStore(s);
        made = s;
        return s.v;
      }),
      storedParts,
      { revalidate: REVALIDATE_S, tags: ["warbeck"] },
    )() as Promise<T>;

  const fresh = await recent(["c", "p"]);
  if (fresh?.kind === "c") {
    dbg("recent-c", fresh.b.at);
    return fresh.b.v;
  }
  // only a cut-short read of the last minute is at hand: the stored complete read, if there is one, wins over it,
  // the same answer the API and the card get; without one, the cut-short read stands (no second read for 60 s)
  const partial = fresh ? fresh.b.v : bridged;
  if (partial !== undefined) {
    const complete = await storedCall(true).catch(() => null);
    if (complete != null && store(complete)) {
      dbg("stored-over-partial");
      bridge.set(key, { at: Date.now(), v: complete });
      return complete;
    }
    dbg(fresh ? "recent-p" : "bridge-p", fresh?.b.at);
    return partial;
  }
  try {
    const v = await storedCall(false);
    if (!made) {
      dbg("stored");
      return v;
    }
    // a complete read made here: its stored write lands before this answers, and it is held as the minute's read
    await flushWrites(storedParts);
    const held = await share("c", made);
    bridge.set(key, { at: Date.now(), v: held.v });
    return held.v;
  } catch (e) {
    if (!(e instanceof NoStore)) throw e;
    const held = await share("p", e.value as { at: number; v: T });
    bridge.set(key, { at: Date.now(), v: held.v });
    return held.v;
  }
}

/* ---------- the read ---------- */

export interface SnapDeps {
  /** a fixed data source (tests); otherwise live or replay from opts */
  source?: DataSource;
  stage?: Stage;
}

function modeKey(opts: CheckOpts, deps: SnapDeps) {
  if (deps.source) return `src:${deps.source.mode}:${deps.source.snapshot?.id ?? ""}`;
  return opts.mode === "replay" ? `replay:${opts.snapshot ?? "default"}` : "live";
}

// a read made on the bundled coin map (CoinGecko's list was slow or down) is kept 60 s, then read live
const isStorable = (r: CheckResult) =>
  r.kind === "unavailable" ? false : r.fallback ? false : r.receipts?.some((x) => x.index) ? false : r.kind === "asset" || r.kind === "mint" ? r.counts.complete : true;

export async function sourceFor(opts: CheckOpts): Promise<DataSource> {
  const { LiveSource } = await import("./sources/live");
  const { ReplaySource, DEFAULT_SNAPSHOT } = await import("./sources/replay");
  return opts.mode === "replay" ? new ReplaySource(opts.snapshot ?? DEFAULT_SNAPSHOT) : new LiveSource();
}

async function target(query: string, opts: CheckOpts, deps: SnapDeps): Promise<Target> {
  const mk = modeKey(opts, deps);
  return cached(
    `alias|${mk}|${normalizeQuery(query)}`,
    async (): Promise<Target> => {
      try {
        return await resolveTarget(deps.source ?? (await sourceFor(opts)), query);
      } catch {
        // could not resolve (a source failed): let the full check decide, and do not store
        return { key: `raw:${normalizeQuery(query)}`, run: query };
      }
    },
    (t) => t.key !== null && !t.key.startsWith("raw:"),
  );
}

function runFull(run: string, opts: CheckOpts, deps: SnapDeps, stage: Stage): Promise<CheckResult> {
  return deps.source ? checkWith(deps.source, run, stage) : check(run, opts, stage);
}

/** Apply what belongs to the query (its words, the pick rule, the other matches) to the shared read. */
function forQuery(r0: CheckResult, query: string, t: Target): CheckResult {
  // the same mint pasted from a different site keeps the site the person used
  const input = parseInput(query);
  const r = r0.pasted && input.kind !== "text" ? { ...r0, pasted: { ...r0.pasted, from: input.from } } : r0;
  if (r.kind !== "asset" && r.kind !== "mint") return { ...r, query };
  if (t.key === null || !t.rule) return { ...r, query };
  const real = new Set(r.real.map((x) => x.coinId));
  const others = (t.others ?? []).filter((o) => o.id !== r.asset.asset.id && !real.has(o.id));
  return { ...r, query, rule: t.rule, otherCandidates: others };
}

const jobs = new Map<string, { header: Deferred<HeaderView | null>; pools: Deferred<PoolsProgress | null> }>();

/**
 * Start (or join) the read for a query. header resolves as soon as CoinGecko answers,
 * pools when the pool search is done, full when everything is read or the budget runs out.
 */
export function startCheck(query: string, opts: CheckOpts, deps: SnapDeps = {}): Job {
  const lead = deferred<MintHead | null>();
  const header = deferred<HeaderView | null>();
  const pools = deferred<PoolsProgress | null>();
  const full = (async (): Promise<CheckResult> => {
    const t0 = Date.now();
    const t = await target(query, opts, deps);
    if (process.env.WARBECK_DEBUG_STAGES === "1") console.log(`[stage] ${query} target ${t.key ?? "final"} +${Date.now() - t0} ms`);
    if (t.key === null) return { ...t.final, query };
    if (t.key.startsWith("addr:") || t.key.startsWith("dexpair:")) return pastedMint(query, t.key, opts, deps, { lead, header, pools });
    lead.resolve(null);
    const key = `full|${modeKey(opts, deps)}|${t.key}`;
    // join a read already running for this asset, so its progress reaches this page too
    let shared = jobs.get(key);
    const mine = !shared;
    if (!shared) {
      shared = { header: deferred(), pools: deferred() };
      jobs.set(key, shared);
    }
    shared.header.promise.then((h) => h && header.resolve({ ...h, query, rule: t.rule ?? h.rule, otherCandidates: (t.others ?? h.otherCandidates).filter((o) => o.id !== h.asset.asset.id) }));
    shared.pools.promise.then((p) => p && pools.resolve(p));
    const stage: Stage = {
      ...deps.stage,
      onHeader: (h) => {
        shared!.header.resolve(h);
        deps.stage?.onHeader?.(h);
      },
      onPools: (p) => {
        shared!.pools.resolve(p);
        deps.stage?.onPools?.(p);
      },
    };
    try {
      let r = await cached(key, () => runFull(t.run, opts, deps, stage), isStorable);
      // outside Next (one process) the last complete read stands in for a cut-short one; inside Next the stored
      // read already is the last complete one, shared, so no instance substitutes its own copy
      if (!inNext() && (r.kind === "asset" || r.kind === "mint")) {
        if (r.counts.complete && !r.fallback) lastFull.set(key, r);
        else {
          const prev = lastFull.get(key);
          if (prev) r = { ...prev, lastFull: true };
        }
      }
      return forQuery(r, query, t);
    } finally {
      if (mine) jobs.delete(key);
      // a cache hit never runs the stages: settle them from the result
      shared.header.resolve(null);
      shared.pools.resolve(null);
    }
  })();
  full.then(
    (r) => {
      lead.resolve(null);
      header.resolve(r.kind === "asset" || r.kind === "mint" ? r : null);
      pools.resolve(r.kind === "asset" || r.kind === "mint" ? { pages: r.counts.pages, target: r.counts.target, pools: r.counts.poolsSeen } : null);
    },
    () => {
      lead.resolve(null);
      header.resolve(null);
      pools.resolve(null);
    },
  );
  return { lead: lead.promise, header: header.promise, pools: pools.promise, full };
}

/**
 * A pasted mint: its own verdict first (coin list, one token read, one pools read, Jupiter; no pool search),
 * then the asset's own read, which is the same shared entry the asset's name page uses.
 */
async function pastedMint(
  query: string,
  key: string,
  opts: CheckOpts,
  deps: SnapDeps,
  out: { lead: Deferred<MintHead | null>; header: Deferred<HeaderView | null>; pools: Deferred<PoolsProgress | null> },
): Promise<CheckResult> {
  const src = deps.source ?? (await sourceFor(opts));
  let start: MintStart;
  try {
    // kept only when every witness answered; with Jupiter down it is read again next time
    start = await cached(`mint|${modeKey(opts, deps)}|${key}`, () => mintHead(src, query), (s) => ("head" in s ? !s.head.witnessDown : s.final.kind !== "unavailable"));
  } catch {
    return { kind: "unavailable", reason: "error", query, mode: opts.mode, receipts: [] };
  }
  if ("final" in start) return { ...start.final, query };
  // the same mint pasted from a different site keeps the site the person used
  const input = parseInput(query);
  const head: MintHead = { ...start.head, query, pasted: { ...start.head.pasted, from: input.kind === "text" ? start.head.pasted.from : input.from } };
  out.lead.resolve(head);
  const asset = startCheck(`cg:${head.asset.kind}:${head.asset.id}`, opts, deps);
  asset.header.then((h) => out.header.resolve(h ? { ...h, kind: "mint", query, headline: head.headline, assetHeadline: h.headline } : null));
  asset.pools.then((p) => out.pools.resolve(p));
  const [page, f] = await Promise.all([asset.full, readFocus(src, head, opts.mode === "live" ? Date.now() + SOFT_BUDGET_MS : undefined)]);
  if (page.kind !== "asset" && page.kind !== "mint") return { ...page, query, pasted: head.pasted };
  return composeMint(page, head, f);
}

/** The one shared read for a query. Same asset, same window: same numbers everywhere. */
export function snapshotFor(query: string, opts: CheckOpts, deps: SnapDeps = {}): Promise<CheckResult> {
  return startCheck(query, opts, deps).full;
}
