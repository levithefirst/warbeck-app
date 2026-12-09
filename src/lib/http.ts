/**
 * Server-side JSON fetcher: timeout, in-memory TTL cache, backoff on 429 and 5xx.
 * Never logs headers (an optional key may be in them).
 */
export class HttpError extends Error {
  constructor(
    public status: number,
    public url: string,
    message?: string,
  ) {
    super(message ?? `HTTP ${status} for ${url}`);
  }
  get rateLimited() {
    return this.status === 429;
  }
}

interface CacheEntry {
  at: number;
  ttl: number;
  value: unknown;
  fetchedAt: string;
  status: number;
}

const g = globalThis as unknown as { __wbCache?: Map<string, CacheEntry>; __wbInflight?: Map<string, Promise<unknown>> };
const cache = (g.__wbCache ??= new Map());
const inflight = (g.__wbInflight ??= new Map());

export interface FetchResult<T> {
  data: T;
  fetchedAt: string;
  status: number;
  cached: boolean;
}

export interface FetchOpts {
  ttlMs?: number;
  headers?: Record<string, string>;
  method?: "GET" | "POST";
  body?: unknown;
  retries?: number;
  timeoutMs?: number;
  cacheKey?: string;
}

const UA = "warbeck/1.0";

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * Per-host pacing. Keyless GeckoTerminal allows about 30 calls a minute and Jupiter lite about
 * 5 per short window, so calls to one host are spaced, and a 429 pauses that host for everyone.
 */
const SPACING_MS: Record<string, number> = {
  "api.geckoterminal.com": 350,
  "lite-api.jup.ag": 300,
  "api.coingecko.com": 250,
};
const gate = ((globalThis as unknown as { __wbGate?: Map<string, number> }).__wbGate ??= new Map<string, number>());

async function waitFor(host: string) {
  const spacing = SPACING_MS[host] ?? 0;
  const now = Date.now();
  const next = Math.max(gate.get(host) ?? 0, now);
  gate.set(host, next + spacing);
  if (next > now) await sleep(next - now);
}

function coolDown(host: string, ms: number) {
  gate.set(host, Math.max(gate.get(host) ?? 0, Date.now() + ms));
}

export async function fetchJson<T>(url: string, opts: FetchOpts = {}): Promise<FetchResult<T>> {
  const key = opts.cacheKey ?? `${opts.method ?? "GET"} ${url} ${opts.body ? JSON.stringify(opts.body) : ""}`;
  const ttl = opts.ttlMs ?? 5 * 60_000;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) {
    return { data: hit.value as T, fetchedAt: hit.fetchedAt, status: hit.status, cached: true };
  }
  const running = inflight.get(key);
  if (running) return running as Promise<FetchResult<T>>;

  const p = (async () => {
    const retries = opts.retries ?? 3;
    let lastErr: unknown;
    const host = (() => {
      try {
        return new URL(url).host;
      } catch {
        return "";
      }
    })();
    for (let attempt = 0; attempt <= retries; attempt++) {
      await waitFor(host);
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 20_000);
      const sentAt = Date.now();
      try {
        const res = await fetch(url, {
          method: opts.method ?? "GET",
          headers: {
            Accept: "application/json",
            "User-Agent": UA,
            ...(opts.body ? { "Content-Type": "application/json" } : {}),
            ...(opts.headers ?? {}),
          },
          body: opts.body ? JSON.stringify(opts.body) : undefined,
          signal: ctrl.signal,
          cache: "no-store",
        });
        clearTimeout(timer);
        if (process.env.WARBECK_DEBUG_HTTP === "1") console.log(`[http] ${host} ${res.status} attempt=${attempt} ${Date.now() - sentAt} ms`);
        if (res.status === 429 || res.status >= 500) {
          lastErr = new HttpError(res.status, url);
          if (attempt < retries) {
            const ra = Number(res.headers.get("retry-after"));
            const wait = Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 8000) : res.status === 429 ? 2000 * 2 ** attempt : 600 * 2 ** attempt;
            coolDown(host, wait);
            continue;
          }
          throw lastErr;
        }
        if (!res.ok) throw new HttpError(res.status, url);
        const data = (await res.json()) as T;
        const fetchedAt = new Date().toISOString();
        cache.set(key, { at: Date.now(), ttl, value: data, fetchedAt, status: res.status });
        return { data, fetchedAt, status: res.status, cached: false };
      } catch (e) {
        clearTimeout(timer);
        if (process.env.WARBECK_DEBUG_HTTP === "1" && !(e instanceof HttpError)) console.log(`[http] ${host} failed attempt=${attempt} ${Date.now() - sentAt} ms ${(e as Error)?.name ?? ""}`);
        lastErr = e;
        if (e instanceof HttpError && e.status !== 429 && e.status < 500) throw e;
        if (attempt < retries) {
          await sleep(500 * 2 ** attempt);
          continue;
        }
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  })();
  inflight.set(key, p);
  try {
    return await p;
  } finally {
    inflight.delete(key);
  }
}

export function isRateLimit(e: unknown): boolean {
  return e instanceof HttpError && e.status === 429;
}
