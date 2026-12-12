import { Suspense } from "react";
import { ProofLine } from "../ProofLine";
import { TrendingStrip } from "../TrendingStrip";
import type { ReactNode } from "react";
import { t, type Key } from "@/i18n";
import { check, stockWord, type CheckOk, type CheckResult } from "@/lib/check";
import { coinIndex } from "@/lib/sources/coin-index";
import { count } from "@/lib/format";
import { repoUrl } from "@/lib/config";
import { payloadFrom } from "@/lib/payload";
import { en } from "@/i18n/en";
import { Badge, SrcLink, T } from "../ui";
import { Button } from "./Button";
import { CheckCta } from "./CheckCta";
import { Icon } from "./Icons";
import { SafetyToggle } from "./SafetyToggle";
import { Section, SectionHead } from "./Section";
import { Tabs } from "./Tabs";
import { Ticker } from "./Ticker";

const SNAP = "2026-12-05";
/** A recorded copy of QRL: the same mint the "paste a mint" chip runs. */
const MINT = "FgukSm3im8DPY6wgiAqCPueZtyXJR1ddBug4HxYCS8Hx";
/**
 * A recorded USDC buy (fixtures/raw/tx-2026-12-07.json), opened as the labelled replay: public RPCs drop old
 * transactions, and the token it bought is in the recordings, so the replay answers in full (final brief item 5).
 */
export const TX = "34mgmnneb4x5ZswW4dREg1xaxZmWowHjqYAg8KW2QFFw4w5cbSPM9irf7G2zzDgHmJZpjKGrNzZACd4jbygmjEoW";
const WALLET = "AVAjXsW4bpuY4eGoysUXrtZrDBHxzV3YvHdZBv2QKYkL";
/** the QRL verdict as a Solana Action, opened on dial.to: read-only, with a box to check another ticker or mint */
export const BLINK = "https://dial.to/?action=solana-action:https://warbeck.vercel.app/api/actions/verdict/qrl";

/** A number from another read links to that read's own page and receipt, in the recorded replay. */
function Linked({ page, id, children }: { page: string; id: string; children: ReactNode }) {
  return (
    <SrcLink href={`${page}${page.includes("?") ? "&" : "?"}mode=replay#r-${id}`} label={t("src.open")}>
      {children}
    </SrcLink>
  );
}

/** The middle of a mint in faint ink, the ends in full: how a person tells two mints apart. */
function MintShort({ mint }: { mint: string }) {
  return (
    <span className="font-mono tabular">
      {mint.slice(0, 4)}
      <span className="text-ink-3">{mint.slice(4, 10)}…</span>
      {mint.slice(-4)}
    </span>
  );
}

function Tick() {
  return (
    <span className="mt-0.5 shrink-0 text-primary">
      <Icon.tick />
    </span>
  );
}

function Checklist({ items, dark = false }: { items: string[]; dark?: boolean }) {
  return (
    <ul className="space-y-2">
      {items.map((x) => (
        <li key={x} className={`t-body-s flex gap-2 ${dark ? "text-white" : "text-ink"}`}>
          <Tick />
          <span>{x}</span>
        </li>
      ))}
    </ul>
  );
}

/** The reasons a verdict already shows, as plain sentences: only those that carry no figure (a figure needs its receipt). */
function plainReasons(r: CheckResult, n = 3): string[] {
  if (r.kind !== "asset" && r.kind !== "mint") return [];
  const out: string[] = [];
  for (const x of [...r.hero, ...r.body]) {
    try {
      const s = t(x.key as Key, x.vars as Record<string, string | number>);
      if (!/\d/.test(s) && !out.includes(s)) out.push(s);
    } catch {
      /* a reason that needs a node to render is left out */
    }
    if (out.length === n) break;
  }
  return out;
}

function headlineOf(r: CheckResult): string {
  if (r.kind !== "asset" && r.kind !== "mint") return "";
  const h = r.kind === "mint" ? r.headline : r.assetHeadline ?? r.headline;
  return t(h.key as Key, h.vars as Record<string, string | number>);
}

/* ---------- D. bento ---------- */

function BentoCard({ title, body, art, wide = false, step }: { title: string; body: string; art: ReactNode; wide?: boolean; step: number }) {
  return (
    <article className={`orv-sq orv-sq-22 flex flex-col bg-surface ${wide ? "min-[810px]:col-span-3" : "min-[810px]:col-span-2"}`} data-reveal="" data-reveal-step={step}>
      <div className="flex h-[250px] items-center justify-center overflow-hidden px-6 max-[1199px]:h-[210px] max-[809px]:h-[230px]" data-reveal="art" aria-hidden="true">
        {art}
      </div>
      <div className="px-6 pb-6">
        <h3 className="t-title-m">{title}</h3>
        <p className="t-body-s mt-2 text-ink-2">{body}</p>
      </div>
    </article>
  );
}

function Bento({ qrl }: { qrl: CheckOk | null }) {
  const busiest = qrl?.copies[0]?.mint ?? MINT;
  const real = qrl?.real[0]?.mint;
  return (
    <Section id="how" labelledBy="how-title">
      <SectionHead id="how-title" eyebrow={t("site.handles_eyebrow")} line1={t("site.handles_line1")} line2={t("site.handles_line2")} sub={t("site.handles_sub")} />
      <div className="mt-16 grid gap-4 min-[810px]:grid-cols-6">
        <BentoCard
          wide
          step={0}
          title={t("site.b1_title")}
          body={t("site.b1_body")}
          art={
            <div className="flex flex-col items-center gap-3">
              <span className="translate-x-6 opacity-90">
                <Badge verdict="real" />
              </span>
              <span className="-translate-y-0.5 scale-125 drop-shadow-[0_12px_18px_rgba(184,58,0,0.18)]">
                <Badge verdict="copy" size="lg" />
              </span>
              <span className="-translate-x-6 opacity-90">
                <Badge verdict="unsure" />
              </span>
            </div>
          }
        />
        <BentoCard
          wide
          step={1}
          title={t("site.b2_title")}
          body={t("site.b2_body")}
          art={
            <div className="orv-sq orv-sq-12 w-full max-w-[320px] bg-bg p-4">
              <p className="t-mono-eyebrow !text-muted">mint</p>
              <p className="mt-2 text-[15px]">
                <MintShort mint={busiest} />
              </p>
              <p className="mt-3 flex items-center gap-2 text-[14px] text-copy">
                <Badge verdict="copy" />
                <span>{t("site.b2_line")}</span>
              </p>
              {real && (
                <p className="mt-2 text-[14px] text-muted">
                  <MintShort mint={real} />
                </p>
              )}
            </div>
          }
        />
        <BentoCard
          step={2}
          title={t("site.b3_title")}
          body={t("site.b3_body")}
          art={
            <div className="orv-sq orv-sq-12 w-full max-w-[240px] bg-bg p-4">
              <p className="flex items-center gap-2 text-muted">
                <Icon.tx />
                <span className="text-[14px]">
                  <MintShort mint={TX} />
                </span>
              </p>
              <p className="mt-3">
                <Badge verdict="copy" />
              </p>
            </div>
          }
        />
        <BentoCard
          step={3}
          title={t("site.b4_title")}
          body={t("site.b4_body")}
          art={
            <div className="w-full max-w-[240px] space-y-2">
              <p className="orv-sq orv-sq-12 flex items-center justify-between bg-bg px-3 py-2.5 text-[14px]">
                <span className="font-medium">USDC</span>
                <Badge verdict="real" />
              </p>
              <p className="orv-sq orv-sq-12 flex items-center justify-between bg-bg px-3 py-2.5 text-[14px]">
                <span className="font-medium">QRL</span>
                <Badge verdict="copy" />
              </p>
            </div>
          }
        />
        <BentoCard
          step={4}
          title={t("site.b5_title")}
          body={t("site.b5_body")}
          art={
            <div className="w-full max-w-[240px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/qrl/opengraph-image" alt="" width={1200} height={630} loading="lazy" decoding="async" className="orv-sq orv-sq-12 aspect-[1200/630] w-full bg-bg object-cover" />
              <p className="mt-3 flex justify-center gap-2">
                <span className="orv-btn orv-btn-secondary t-button !h-8 !px-3">{t("share.button")}</span>
                <span className="orv-btn orv-btn-secondary t-button !h-8 !px-3">{t("warn.button")}</span>
              </p>
            </div>
          }
        />
      </div>
    </Section>
  );
}

/* ---------- E. worked example ---------- */

function Statement({ ant }: { ant: CheckOk | null }) {
  if (!ant) return null;
  const p = payloadFrom(ant);
  const page = "/anthropic";
  const searchId = ant.receipts.find((x) => x.id.startsWith("gt-search"))?.id;
  const products = Number(ant.headline.vars.n ?? 0);
  const kind = stockWord(ant.asset.asset.assetType);
  return (
    <section aria-labelledby="example-title" className="orv-section !pt-0">
      <div className="orv-content">
        <article className="orv-sq orv-sq-22 grid overflow-hidden bg-surface min-[810px]:grid-cols-[35%_1fr]" data-reveal="">
          <div className="relative flex min-h-[200px] items-center justify-center overflow-hidden bg-inverse" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/warbeck-mark-dark.svg" alt="" width={220} height={220} className="h-[180px] w-[180px] opacity-90 sm:h-[220px] sm:w-[220px]" />
          </div>
          <div className="flex flex-col gap-6 p-6 sm:p-8">
            <p className="t-mono-eyebrow">{t("site.statement_eyebrow")}</p>
            <p id="example-title" className="text-[20px] leading-[1.25] tracking-[-0.02em] max-[809px]:text-[18px]">
              <T
                k={ant.headline.key}
                v={{
                  ...(ant.headline.vars as Record<string, ReactNode>),
                  n: (
                    <Linked page={page} id="cg-coins">
                      {products}
                    </Linked>
                  ),
                }}
              />
            </p>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="t-title-m">{ant.asset.asset.name}</p>
                <p className="t-body-s text-muted">{t(`asset.kind_${kind}`)}</p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-danger-tint px-2.5 py-1 font-mono text-[12px] uppercase text-danger">
                <span className="h-1.5 w-1.5 rounded-full bg-danger" aria-hidden="true" />
                {t(`site.chip_${kind}`)}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-6">
              <div>
                <dt className="t-caption order-2 text-muted">{t("site.statement_products")}</dt>
                <dd className="text-[40px] leading-none tracking-[-0.04em] max-[809px]:text-[32px]">
                  <Linked page={page} id="cg-coins">
                    {products}
                  </Linked>
                </dd>
              </div>
              {p.count != null && searchId && (
                <div>
                  <dt className="t-caption text-muted">{t("site.statement_copies")}</dt>
                  <dd className="text-[40px] leading-none tracking-[-0.04em] max-[809px]:text-[32px]">
                    <Linked page={page} id={searchId}>
                      {p.count}
                    </Linked>
                  </dd>
                </div>
              )}
            </dl>
            <p className="font-mono text-[12px] uppercase text-muted">
              {t("site.statement_caption", { date: "" }).trim()}{" "}
              {searchId && (
                <Linked page={page} id={searchId}>
                  {p.stamp}
                </Linked>
              )}
            </p>
          </div>
        </article>
      </div>
    </section>
  );
}

/* ---------- F. examples ---------- */

interface Example {
  id: string;
  label: string;
  icon: ReactNode;
  href: string;
  r: CheckResult | null;
  headline: string;
  points: string[];
  stat?: { n: number; label: string; id: string };
}

function ExamplePanel({ x }: { x: Example }) {
  const verdict = x.r && (x.r.kind === "asset" || x.r.kind === "mint") ? (x.r.kind === "mint" ? x.r.headline.verdict : (x.r.assetHeadline ?? x.r.headline).verdict) : null;
  return (
    <article className="orv-sq orv-sq-22 grid overflow-hidden bg-surface min-[810px]:grid-cols-2">
      <div className="flex flex-col gap-5 p-6 sm:p-10">
        <h3 className="t-title-l">{x.headline}</h3>
        <Checklist items={x.points} />
        <div className="mt-auto pt-6">
          <Button href={x.href}>{t("site.examples_open")}</Button>
        </div>
      </div>
      <div className="relative min-h-[320px] overflow-hidden bg-bg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/site/${x.id}-light.webp`} alt="" width={640} height={800} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-top dark:hidden" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/site/${x.id}-dark.webp`} alt="" width={640} height={800} loading="lazy" decoding="async" className="absolute inset-0 hidden h-full w-full object-cover object-top dark:block" />
        {verdict && (
          <span className="orv-sq orv-sq-12 absolute top-4 right-4 bg-glass p-2 backdrop-blur-md">
            <Badge verdict={verdict} />
          </span>
        )}
        {x.stat && (
          <p className="orv-sq orv-sq-12 absolute bottom-4 left-4 bg-inverse/95 p-3 text-white backdrop-blur-md">
            <span className="block text-[14px] text-white/75">{x.label}</span>
            <span className="block text-[24px] leading-tight tracking-[-0.04em]">
              <Linked page={x.href.split("?")[0]} id={x.stat.id}>
                {x.stat.n}
              </Linked>
            </span>
            <span className="block text-[14px] text-white/75">{x.stat.label}</span>
          </p>
        )}
      </div>
    </article>
  );
}

function statOf(r: CheckResult | null): Example["stat"] {
  if (!r || (r.kind !== "asset" && r.kind !== "mint")) return undefined;
  const p = payloadFrom(r);
  const id = r.receipts.find((x) => x.id.startsWith("gt-search"))?.id;
  return p.count != null && id ? { n: p.count, label: t("site.statement_copies"), id } : undefined;
}

function Examples({ reads }: { reads: Record<string, CheckResult | null> }) {
  const mk = (id: string, label: string, icon: ReactNode, href: string, r: CheckResult | null, fallback: string, fallbackPoints: string[]): Example => {
    const pts = r ? plainReasons(r) : [];
    return { id, label, icon, href, r, headline: (r && headlineOf(r)) || fallback, points: pts.length ? pts : fallbackPoints, stat: statOf(r) };
  };
  const items: Example[] = [
    mk("qrl", t("site.tab_qrl"), <Icon.twin />, "/qrl", reads.qrl, "", []),
    mk("usdc", t("site.tab_usdc"), <Icon.coin />, "/usdc", reads.usdc, "", []),
    mk("anthropic", t("site.tab_anthropic"), <Icon.scale />, "/anthropic", reads.anthropic, "", []),
    mk("mint", t("site.tab_mint"), <Icon.hash />, `/${MINT}`, reads.mint, "", []),
    mk("tx", t("site.tab_tx"), <Icon.tx />, `/tx/${TX}?mode=replay`, null, t("site.b3_title"), [t("site.b3_body"), t("site.s3_name_b"), t("site.s3_name_c")]),
    mk("wallet", t("site.tab_wallet"), <Icon.wallet />, `/wallet/${WALLET}`, null, t("site.b4_title"), [t("site.b4_body"), t("site.s3_name_b"), t("site.s3_name_c")]),
  ];
  return (
    <Section id="examples" labelledBy="examples-title">
      <SectionHead id="examples-title" eyebrow={t("site.examples_eyebrow")} line1={t("site.examples_line1")} line2={t("site.examples_line2")} sub={t("site.examples_sub")} />
      <div className="mt-16" data-reveal="">
        <Tabs label={t("site.examples_eyebrow")} tabs={items.map((x) => ({ id: x.id, label: x.label, icon: x.icon }))} panels={items.map((x) => <ExamplePanel key={x.id} x={x} />)} />
      </div>
    </Section>
  );
}

/* ---------- G. proof ---------- */

function Proof({ reads }: { reads: Array<CheckResult | null> }) {
  const cards: Array<[ReactNode, string, string, string]> = [
    [<Icon.twin key="i" />, t("site.p1_title"), t("site.p1_body"), "src/lib/sources/live.ts"],
    [<Icon.pools key="i" />, t("site.p2_title"), t("site.p2_body"), "src/lib/sources/live.ts"],
    [<Icon.eye key="i" />, t("site.p3_title"), t("site.p3_body"), "src/lib/sources/live.ts"],
    [<Icon.scale key="i" />, t("site.p4_title"), t("site.p4_body"), "src/lib/reserves.ts"],
    [<Icon.rule key="i" />, t("site.p5_title"), t("site.p5_body"), "src/lib/match.ts"],
    [<Icon.count key="i" />, t("site.p6_title"), t("site.p6_body"), "src/lib/check.ts"],
  ];
  const repo = repoUrl();
  // every figure here is a constant of the code, counted at render
  const kinds = Object.keys(en).filter((k) => k.startsWith("src.") && k !== "src.open").length;
  const ix = coinIndex();
  // copies only when all three recorded reads have a settled count; otherwise the stat is left out
  const counts = reads.map((r) => (r && (r.kind === "asset" || r.kind === "mint") ? payloadFrom(r).count : null));
  const stats: Array<[string, string]> = [
    [count(kinds), t("site.stat_kinds")],
    [count(ix.coins.length + ix.rwas.length), t("site.stat_names")],
    ...(counts.every((n) => n != null) ? ([[count(counts.reduce((a, b) => a! + b!, 0)!), t("site.stat_copies")]] as Array<[string, string]>) : []),
  ];
  return (
    <Section id="sources" labelledBy="sources-title">
      <SectionHead id="sources-title" eyebrow={t("site.proof_eyebrow")} line1={t("site.proof_line1")} line2={t("site.proof_line2")} sub={t("site.proof_sub")} />
      <div className="mt-16 grid gap-4 min-[810px]:grid-cols-3">
        {cards.map(([icon, title, body, path], i) => (
          <article key={title} className="orv-sq orv-sq-22 flex min-h-[220px] flex-col bg-surface p-6" data-reveal="" data-reveal-step={i % 3}>
            <h3 className="t-title-m flex items-center gap-2">
              <span className="text-muted">{icon}</span>
              {title}
            </h3>
            <p className="t-body-s mt-3 text-ink">{body}</p>
            <p className="mt-auto pt-6">
              <span className="t-body-s block font-medium">{t("site.proof_source")}</span>
              {repo ? (
                <a className="font-mono text-[14px] text-muted underline" href={`${repo}/blob/main/${path}`} target="_blank" rel="noopener noreferrer">
                  {path}
                </a>
              ) : (
                <span className="font-mono text-[14px] text-muted">{path}</span>
              )}
            </p>
          </article>
        ))}
      </div>
      <dl className="mt-16 grid grid-cols-1 gap-8 text-center sm:grid-cols-3" data-stats="">
        {stats.map(([n, label]) => (
          <div key={label} className="flex flex-col-reverse justify-end gap-2" data-reveal="">
            <dt className="t-caption text-muted">{label}</dt>
            <dd className="t-display-l tabular">{n}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

/* ---------- H. safety ---------- */

function SafetyCard({ title, body, items, dark = false, chip, action }: { title: string; body: string; items: string[]; dark?: boolean; chip?: string; action?: ReactNode }) {
  return (
    <article className={`orv-sq orv-sq-22 flex flex-col gap-4 p-6 ${dark ? "bg-inverse text-white" : "bg-surface"}`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="t-title-m">{title}</h3>
        {chip && <span className="shrink-0 whitespace-nowrap rounded-full bg-white px-2 py-0.5 font-mono text-[12px] uppercase text-inverse">{chip}</span>}
      </div>
      <p className={`t-body-s ${dark ? "text-white/70" : "text-ink-2"}`}>{body}</p>
      <Checklist items={items} dark={dark} />
      {action && <div className="mt-auto pt-2">{action}</div>}
    </article>
  );
}

function Safety() {
  const claim = t("footer.no_claim").split(/(?<=\.)\s+/);
  const cards = (mint: boolean) => (
    <div className="grid gap-4 min-[810px]:grid-cols-3">
      <SafetyCard
        title={t("site.s1_title")}
        body={t("site.s1_body")}
        items={mint ? [t("site.s1_mint_a"), t("site.s1_mint_b"), t("site.s1_mint_c")] : [t("site.s1_name_a"), t("site.s1_name_b"), t("site.s1_name_c")]}
      />
      <SafetyCard
        dark
        title={t("site.s2_title")}
        chip={t("site.limits")}
        body={claim[0] ?? ""}
        items={claim.slice(1)}
        action={<Button href="#sources" variant="secondary">{t("site.s2_read")}</Button>}
      />
      <SafetyCard
        title={t("site.s3_title")}
        body={t("site.s3_body")}
        items={mint ? [t("site.s3_mint_a"), t("site.s3_mint_b"), t("site.s3_mint_c")] : [t("site.s3_name_a"), t("site.s3_name_b"), t("site.s3_name_c")]}
      />
    </div>
  );
  return (
    <Section id="safety" labelledBy="safety-title">
      <SectionHead id="safety-title" eyebrow={t("site.safety_eyebrow")} line1={t("site.safety_line1")} line2={t("site.safety_line2")} />
      <div className="mt-12" data-reveal="">
        <SafetyToggle label={t("site.safety_compare")} a={t("site.safety_names")} b={t("site.safety_mints")} chipA="name" chipB="mint" names={cards(false)} mints={cards(true)} />
        <p className="t-caption mt-8 text-center text-muted">{t("verdict.identity_only")}</p>
      </div>
    </Section>
  );
}

/* ---------- I. call to action ---------- */

function CtaSplit() {
  return (
    <section aria-labelledby="cta-title" className="orv-section">
      <div className="orv-content">
        <article className="orv-sq orv-sq-22 grid overflow-hidden bg-surface min-[810px]:grid-cols-[1fr_1.1fr]" data-reveal="">
          <div className="flex flex-col gap-5 p-6 sm:p-10">
            <p className="t-mono-eyebrow">{t("site.cta_eyebrow")}</p>
            <h2 id="cta-title" className="t-title-l">
              <span className="block">{t("site.cta_line1")}</span>
              <span className="block">{t("site.cta_line2")}</span>
            </h2>
            <p className="t-body-l text-ink-2">{t("site.cta_body")}</p>
            <div className="mt-auto flex flex-wrap gap-2 pt-6">
              <CheckCta>{t("site.cta")}</CheckCta>
              <Button href="#how" variant="secondary">
                {t("site.see_how")}
              </Button>
            </div>
            <p className="t-body-s text-ink-2" data-elsewhere="">
              {t("site.elsewhere")}{" "}
              <a className="font-medium underline underline-offset-4" href={BLINK} target="_blank" rel="noopener noreferrer" data-blink-link="">
                {t("site.elsewhere_blink")}
              </a>
              {" · "}
              <a className="font-medium underline underline-offset-4" href="https://t.me/warbeckbot" target="_blank" rel="noopener noreferrer">
                {t("site.elsewhere_tg")}
              </a>
            </p>
          </div>
          <div className="relative min-h-[280px] overflow-hidden bg-inverse" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/site/qrl-light.webp" alt="" width={640} height={800} loading="lazy" decoding="async" className="orv-sq orv-sq-12 absolute top-8 left-8 w-[120%] max-w-none shadow-[0_18px_36px_-18px_rgba(0,0,0,0.5)] dark:hidden" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/site/qrl-dark.webp" alt="" width={640} height={800} loading="lazy" decoding="async" className="orv-sq orv-sq-12 absolute top-8 left-8 hidden w-[120%] max-w-none dark:block" />
          </div>
        </article>
      </div>
    </section>
  );
}

/** Everything below the live verdict on the home page. The sections read the recorded replay; the trending strip reads CoinGecko on request, kept 10 minutes. */
export async function HomeSections({ mode }: { mode: "live" | "replay" }) {
  const read = async (q: string) => {
    try {
      return await check(q, { mode: "replay", snapshot: SNAP });
    } catch {
      return null;
    }
  };
  const [qrl, usdc, anthropic, mint] = await Promise.all([read("QRL"), read("USDC"), read("Anthropic"), read(MINT)]);
  const ok = (r: CheckResult | null) => (r && r.kind === "asset" ? (r as CheckOk) : null);
  return (
    <>
      <Suspense fallback={null}>
        <ProofLine mode={mode} />
      </Suspense>
      <Suspense fallback={null}>
        <TrendingStrip mode={mode} />
      </Suspense>
      <Ticker />
      <Bento qrl={ok(qrl)} />
      <Statement ant={ok(anthropic)} />
      <Examples reads={{ qrl, usdc, anthropic, mint }} />
      <Proof reads={[qrl, usdc, anthropic]} />
      <Safety />
      <CtaSplit />
    </>
  );
}
