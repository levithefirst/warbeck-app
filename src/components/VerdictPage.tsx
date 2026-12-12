import { Suspense } from "react";
import { RESERVE_CAP } from "@/lib/check";
import type { DataMode } from "@/lib/config";
import { resolveMode } from "@/lib/mode";
import { startCheck, type Job } from "@/lib/snapshot";
import type { SnapshotId } from "@/lib/sources/replay";
import { Banner, CheckView, ExampleLine, MintLead, MoneyCard, VerdictBody, VerdictHeader } from "./CheckView";
import { PoisonAlert } from "./RealCard";
import { HeaderSkeleton, Progress, type Step } from "./Progress";
import { Shell } from "./Shell";
import { HomeSections } from "./site/HomeSections";
import { payloadFrom } from "@/lib/payload";
import { t } from "@/i18n";
import type { CheckResult } from "@/lib/check";
import { freshLabel } from "@/lib/fresh";
import { bakedFor } from "@/lib/baked";
import { Badge } from "./ui";

/** A pasted mint: what that mint is comes first (no pool search needed), then the asset's own answer. */
async function LeadPart({ job, runKey, nested }: { job: Job; runKey: string; nested: boolean }) {
  const l = await job.lead;
  if (!l) return <HeaderPart job={job} runKey={runKey} nested={nested} />;
  return (
    <div className="space-y-5" data-kind="mint">
      <MintLead sub={nested} v={{ headline: l.headline, focus: l.focus, pasted: l.pasted, receipts: l.receipts, query: nested ? undefined : l.query }} />
      <Suspense fallback={<Progress runKey={runKey} steps={[{ key: "progress.mint_done", done: true }, { key: "progress.pools", done: false }]} />}>
        <HeaderPart job={job} runKey={runKey} skipLead nested={nested} />
      </Suspense>
    </div>
  );
}

/** Header first: it needs only CoinGecko. Then the pool search, then the chain reads. */
async function HeaderPart({ job, runKey, skipLead = false, nested }: { job: Job; runKey: string; skipLead?: boolean; nested: boolean }) {
  const h = await job.header;
  if (!h) {
    return <CheckView r={await job.full} skipLead={skipLead} nested={nested} />;
  }
  return (
    <div className="space-y-5" data-kind={h.kind} data-asset={h.asset.asset.id}>
      <VerdictHeader
        nested={nested}
        h={h}
        money={
          <Suspense fallback={null}>
            <MoneyPart job={job} />
          </Suspense>
        }
      />
      <Suspense fallback={<Progress runKey={runKey} steps={[{ key: "progress.coins_done", done: true }, { key: "progress.pools", done: false }]} />}>
        <AfterPools job={job} runKey={runKey} nested={nested} />
      </Suspense>
    </div>
  );
}

async function AfterPools({ job, runKey, nested }: { job: Job; runKey: string; nested: boolean }) {
  const p = await job.pools;
  const steps: Step[] = [
    { key: "progress.coins_done", done: true },
    // only what is true now: never "0 of N" pages once the search has answered
    !p ? { key: "progress.pools", done: false } : p.pages === 0 ? { key: "progress.pools_retry", done: false } : { key: "progress.pools_done", vars: { pools: p.pools, pages: p.pages }, done: true },
    { key: "progress.balances", vars: { cap: RESERVE_CAP }, done: false },
  ];
  return (
    <Suspense fallback={<Progress runKey={runKey} steps={steps} />}>
      <BodyPart job={job} nested={nested} />
    </Suspense>
  );
}

/** The busiest copy's money card, inside the verdict card, once the balances are read. */
async function MoneyPart({ job }: { job: Job }) {
  const r = await job.full;
  return r.kind === "asset" || r.kind === "mint" ? <MoneyCard r={r} /> : null;
}

async function BodyPart({ job, nested }: { job: Job; nested: boolean }) {
  const r = await job.full;
  if (r.kind !== "asset" && r.kind !== "mint") return <CheckView r={r} nested={nested} />;
  // the header came from the live read; if the body is a labelled fallback, say so right above it
  return (
    <>
      {r.fallback && <Banner r={r} />}
      <VerdictBody r={r} skipFocus={r.kind === "mint"} />
    </>
  );
}

async function ExamplePart({ job }: { job: Job }) {
  return <ExampleLine r={await job.full} />;
}

/** The window's read time: the same stamp the count and the share card show. */
function readTime(r: CheckResult | null): string | null {
  if (!r) return null;
  const stamp = payloadFrom(r).stamp;
  return stamp ? t("site.window_read", { time: stamp }) : null;
}

/** The live chip: "Live read" only for a read under 5 minutes old, else how old it is, with a link to read again. */
function Fresh({ r, query }: { r: CheckResult | null; query: string }) {
  const at = r && (r.kind === "asset" || r.kind === "mint") ? r.readAt : null;
  const f = freshLabel(at);
  return (
    <span data-fresh={f.live ? "live" : "cached"}>
      {f.text}
      {!f.live && (
        <>
          {" · "}
          <a href={`/${encodeURIComponent(query)}`} className="underline" data-refresh="">
            {t("site.window_refresh")}
          </a>
        </>
      )}
    </span>
  );
}

async function FreshPart({ job, query }: { job: Job; query: string }) {
  return <Fresh r={await job.full.catch(() => null)} query={query} />;
}

async function ReadTime({ job }: { job: Job }) {
  return <>{readTime(await job.full.catch(() => null))}</>;
}

/** The last full read baked at build time, labelled with its date, shown only until the live read is in. */
function BakedLine({ query }: { query: string }) {
  const b = bakedFor(query);
  if (!b || !b.title) return null;
  const d = new Date(b.readAt);
  const day = Number.isFinite(d.getTime()) ? `${d.getUTCDate()} ${d.toLocaleString("en-US", { month: "short", timeZone: "UTC" })}` : "";
  return (
    <section className="orv-sq orv-sq-22 bg-surface p-5 sm:p-6" data-baked="">
      <p className="t-mono-eyebrow text-muted">{t("baked.label", { day })}</p>
      <p className="mt-2 text-xl font-medium leading-snug tracking-[-0.02em]">
        {b.verdict && <Badge verdict={b.verdict} />} <span>{b.title}</span>
      </p>
      {b.copies != null && <p className="mt-2">{t("baked.copies", { n: b.copies })}</p>}
      <p className="mt-2 text-sm text-muted">{t("baked.note")}</p>
    </section>
  );
}

function Starting({ runKey, query }: { runKey: string; query: string }) {
  return (
    <div className="space-y-5">
      <BakedLine query={query} />
      <HeaderSkeleton />
      <Progress runKey={runKey} steps={[{ key: "progress.coins", done: false }]} />
    </div>
  );
}

/** The shell (header, search) paints at once; the verdict streams in part by part. */
export async function VerdictPage({ query, sp, home = false }: { query: string; sp: Record<string, string | string[] | undefined>; home?: boolean }) {
  const { mode, snapshot } = await resolveMode(sp);
  const runKey = `${query}|${mode}|${snapshot}`;
  const job = startCheck(query, { mode: mode as DataMode, snapshot: snapshot as SnapshotId });
  // A cached read answers in a few ms: render it whole, with no progress shell in the HTML at all.
  // A slow one streams as before.
  const quick = await Promise.race([job.full.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 800))]);
  if (quick) {
    return (
      <Shell
        query={query}
        mode={mode}
        snapshot={snapshot}
        home={home}
        readAt={readTime(quick)}
        fresh={<Fresh r={quick} query={query} />}
        // nothing was read for a page that found nothing: no Live read pill on it (final brief item 14)
        chip={quick.kind === "nomatch" && !quick.token ? "none" : "mode"}
        after={home ? <HomeSections mode={mode} /> : null}
      >
        {home && <ExampleLine r={quick} />}
        {!home && <PoisonAlert query={query} />}
        <CheckView r={quick} nested={home} />
      </Shell>
    );
  }
  return (
    <Shell
      query={query}
      mode={mode}
      snapshot={snapshot}
      home={home}
      readAt={
        <Suspense fallback={<span data-reading="">{t("site.window_reading")}</span>}>
          <ReadTime job={job} />
        </Suspense>
      }
      fresh={
        <Suspense fallback={<span data-reading="">{t("site.window_reading")}</span>}>
          <FreshPart job={job} query={query} />
        </Suspense>
      }
      after={home ? <HomeSections mode={mode} /> : null}
    >
      {home && (
        <Suspense fallback={null}>
          <ExamplePart job={job} />
        </Suspense>
      )}
      {!home && <PoisonAlert query={query} />}
      <Suspense key={runKey} fallback={<Starting runKey={runKey} query={query} />}>
        <LeadPart job={job} runKey={runKey} nested={home} />
      </Suspense>
    </Shell>
  );
}
