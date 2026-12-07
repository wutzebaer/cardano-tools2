import { POOL_TICKER } from "@cardano/pool";
import { SITE_URL } from "@cardano/site";
import { LocalNumber } from "@components/LocalNumber";
import { Loading, Notice, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import { SparklesIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import { ReactNode, Suspense } from "react";
import { AddressProps, inputOf } from "../../check/addressParam";
import CheckForm from "../../check/CheckForm";
import OfficialPolicy from "../OfficialPolicy";
import { loadWrapped, Wrapped, wrappedYear } from "../wrappedLogic";
import { returnVerdict } from "../wrappedStats";

export async function generateMetadata({ params }: AddressProps): Promise<Metadata> {
  const year = wrappedYear();
  const data = await loadWrapped(await inputOf(params), year);
  const title = "error" in data ? `Cardano Wrapped ${year}` : `${data.name}: Cardano Wrapped ${year}`;
  const description = "error" in data ? data.error : `${data.persona.title}. ${data.persona.text}`;
  return {
    title,
    description,
    // years of single addresses are for sharing, not for search engines
    robots: { index: false },
    openGraph: { title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

function Stat({ value, label, detail, small }: { value: ReactNode; label: string; detail?: ReactNode; small?: boolean }) {
  return (
    <div className="surface flex flex-col gap-1 p-5">
      <p className={`text-brand font-semibold tracking-tight break-words ${small ? "text-xl sm:text-2xl" : "text-3xl sm:text-4xl"}`}>{value}</p>
      <p className="text-sm font-medium">{label}</p>
      {detail ? <p className="text-xs text-base-content/50">{detail}</p> : null}
    </div>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Rewards month by month as bars, the best month in the brand colours. */
function Months({ data }: { data: Wrapped }) {
  const { monthsAda, bestMonth } = data.stats;
  const highest = Math.max(...monthsAda, 1);
  return (
    <section className="surface flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-semibold">Rewards month by month</h3>
        {bestMonth != null ? (
          <p className="text-sm text-base-content/60">
            Best month: <span className="text-brand font-semibold">{MONTH_NAMES[bestMonth]}</span>, <LocalNumber value={Math.round(monthsAda[bestMonth])} /> ₳
          </p>
        ) : null}
      </div>
      <div className="flex h-40 items-end gap-1.5 sm:gap-3">
        {monthsAda.map((ada, month) => (
          <div key={MONTHS[month]} className="flex h-full flex-1 flex-col items-center justify-end gap-2" title={`${MONTH_NAMES[month]}: ${Math.round(ada)} ADA`}>
            <div
              className={`w-full rounded-t-md ${month === bestMonth ? "bg-linear-to-t from-primary to-accent" : ada > 0 ? "bg-primary/35" : "bg-base-300"}`}
              style={{ height: `${Math.max((ada / highest) * 100, ada > 0 ? 4 : 2)}%` }}
            />
            <span className={`text-[10px] sm:text-xs ${month === bestMonth ? "font-semibold text-accent" : "text-base-content/50"}`}>{MONTHS[month]}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The return on the stake next to the network, as two bars. No balance is shown, only percent. */
function ReturnCompare({ own, network, input }: { own: number; network: number; input: string }) {
  const top = Math.max(own, network) * 1.15;
  const rows = [
    { label: "Your stake", value: own, bar: "bg-linear-to-r from-primary to-accent" },
    { label: "Network average", value: network, bar: "bg-base-content/30" },
  ];
  return (
    <div className="surface flex flex-col gap-4 p-5 sm:p-6">
      <h3 className="text-lg font-semibold">Your return</h3>
      <div className="flex flex-col gap-3">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-col gap-1">
            <div className="flex justify-between text-sm">
              <span className="text-base-content/70">{row.label}</span>
              <span className="font-semibold">{row.value.toFixed(2)} % per year</span>
            </div>
            <div className="h-3 rounded-full bg-base-300">
              <div className={`h-3 rounded-full ${row.bar}`} style={{ width: `${(row.value / top) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
      <p className="text-sm text-base-content/65">
        Your rewards were {returnVerdict(own, network)}.{" "}
        <Link href={`/check/${encodeURIComponent(input)}`} className="text-primary hover:underline">
          The staking check
        </Link>{" "}
        shows what decides it: fees, pool size and blocks.
      </p>
    </div>
  );
}

/** The fun facts of the year, each a small card, the most interesting first. */
function Facts({ data }: { data: Wrapped }) {
  if (!data.facts.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-lg font-semibold">Fun facts</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {data.facts.map((fact) => (
          <div key={fact.label + fact.value} className="surface flex gap-4 p-5">
            <span className="text-3xl leading-none" aria-hidden>
              {fact.emoji}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-xs tracking-wide text-base-content/50 uppercase">{fact.label}</p>
              <p className="text-brand text-xl font-semibold break-words">{fact.value}</p>
              {fact.detail ? <p className="text-xs text-base-content/55">{fact.detail}</p> : null}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function shareText(data: Wrapped) {
  return `my ${data.year} on #Cardano: "${data.persona.title}" 🏆 what's yours?`;
}

function Result({ data, input }: { data: Wrapped; input: string }) {
  const url = `${SITE_URL}/wrapped/${encodeURIComponent(input)}`;
  const mintHref = `/mint?wrapped=${encodeURIComponent(input)}`;
  const intent = `https://x.com/intent/post?text=${encodeURIComponent(shareText(data))}&url=${encodeURIComponent(url)}`;
  return (
    <div className="flex flex-col gap-6">
      <section className="relative overflow-hidden rounded-box border border-line bg-linear-to-br from-[#070b1d] via-[#151a4a] to-[#2a1458] px-6 py-10 sm:px-10">
        <div className="pointer-events-none absolute -top-24 -right-16 size-80 rounded-full bg-primary/25 blur-3xl" />
        <div className="relative flex flex-col gap-3">
          <p className="section-label text-accent">
            {data.name} · Cardano Wrapped {data.year}
          </p>
          <h2 className="bg-linear-to-r from-accent via-primary to-[#a78bfa] bg-clip-text text-4xl font-semibold tracking-tight text-transparent sm:text-6xl">{data.persona.title}</h2>
          <p className="max-w-xl text-base leading-relaxed text-white/75">{data.persona.text}</p>
          {data.badges.length ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-white/50">Also:</span>
              {data.badges.map((badge) => (
                <span key={badge} className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs text-white/80">
                  {badge}
                </span>
              ))}
            </div>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Link href={mintHref} className="btn btn-primary btn-lg shadow-lg shadow-primary/30">
              <SparklesIcon className="size-5" />
              Mint my Wrapped as NFT
            </Link>
            <a href={intent} target="_blank" rel="noopener noreferrer" className="btn btn-sm border-white/20 bg-white/10 text-white hover:bg-white/20">
              Share on X
            </a>
          </div>
          <p className="text-xs text-white/55">Free, one per address, official Cardano Tools policy. You only pay the network fee.</p>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          value={
            <>
              <LocalNumber value={Math.round(data.rewardsAda)} /> ₳
            </>
          }
          label="Staking rewards"
          detail={data.rewardsUsd != null ? <>about $<LocalNumber value={Math.round(data.rewardsUsd)} /> on the days they were paid</> : undefined}
        />
        <Stat value={<LocalNumber value={data.rewardEpochs} />} label="Epochs with rewards" detail="An epoch lasts 5 days, a year has about 73" />
        <Stat value={<LocalNumber value={data.transactions} />} label="Transactions" />
        <Stat value={data.firstYear ?? "–"} label="On chain since" />
      </section>

      {data.stats.bestMonth != null ? <Months data={data} /> : null}

      <Facts data={data} />

      <section className="relative overflow-hidden rounded-box border border-primary/40 bg-linear-to-r from-primary/15 via-base-200 to-accent/15 p-6 sm:p-8">
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <h3 className="text-xl font-semibold tracking-tight sm:text-2xl">Keep your {data.year} forever: mint it as an NFT</h3>
            <p className="max-w-xl text-sm text-base-content/65">
              Your title, your picture and your fun facts, on chain under the official Cardano Wrapped policy. Only cardano-tools.io can co-sign it, so nobody can fake one. One per address, free of
              charge, until January 31.
            </p>
          </div>
          <Link href={mintHref} className="btn btn-primary btn-lg shrink-0">
            <SparklesIcon className="size-5" />
            Mint my Wrapped
          </Link>
        </div>
      </section>

      <Suspense fallback={null}>
        <OfficialPolicy year={data.year} />
      </Suspense>

      {data.stats.ownReturn != null && data.networkReturn != null ? <ReturnCompare own={data.stats.ownReturn} network={data.networkReturn} input={input} /> : null}

      <section className="grid grid-cols-2 gap-3">
        <Stat value={data.poolTicker ? `[${data.poolTicker}]` : "none"} label="Stake pool" detail={data.poolTicker ? "where the stake is now" : "not staking right now"} />
        <Stat small={(data.vote?.length ?? 0) > 12} value={data.vote ?? "open"} label="Vote" detail={data.vote ? "where the voting rights go" : "no choice yet: rewards cannot be withdrawn"} />
      </section>

      <section className="surface flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-base-content/65">
          {data.vote ? "Want to know whether your pool is still a good choice?" : "Your voting choice is missing, so your rewards cannot be withdrawn."} The free staking check shows it in a minute.
        </p>
        <Link href={`/check/${encodeURIComponent(input)}`} className="btn btn-sm shrink-0 border-line bg-base-300">
          Check this address
        </Link>
      </section>
      <p className="text-xs text-base-content/45">
        Made by Cardano Tools, free tools paid for by the stake pool [{POOL_TICKER}]. Prices are daily closes from Kraken.
      </p>
    </div>
  );
}

async function Load({ input }: { input: string }) {
  const data = await loadWrapped(input, wrappedYear());
  return "error" in data ? <Notice tone="warning">{data.error}</Notice> : <Result data={data} input={input} />;
}

export default async function Page({ params }: AddressProps) {
  const input = await inputOf(params);
  return (
    <>
      <PageHeader title={`Cardano Wrapped ${wrappedYear()}`} art="rewards" compact>
        Your year on Cardano in one picture
      </PageHeader>
      <div className="flex flex-col gap-4 sm:gap-8">
        <CheckForm initial={input} base="/wrapped" submitLabel="Show my year" />
        <Suspense key={input} fallback={<Loading>Going through the year</Loading>}>
          <Load input={input} />
        </Suspense>
      </div>
    </>
  );
}
