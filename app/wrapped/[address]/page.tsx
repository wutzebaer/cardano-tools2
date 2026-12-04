import { POOL_TICKER } from "@cardano/pool";
import { SITE_URL } from "@cardano/site";
import { LocalNumber } from "@components/LocalNumber";
import { Loading, Notice, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { ReactNode, Suspense } from "react";
import { AddressProps, inputOf } from "../../check/addressParam";
import CheckForm from "../../check/CheckForm";
import { loadWrapped, Wrapped, wrappedYear } from "../wrappedLogic";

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

function shareText(data: Wrapped) {
  return `my ${data.year} on #Cardano: "${data.persona.title}" 🏆 what's yours?`;
}

function Result({ data, input }: { data: Wrapped; input: string }) {
  const url = `${SITE_URL}/wrapped/${encodeURIComponent(input)}`;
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
          <div className="mt-2 flex flex-wrap gap-2">
            <a href={intent} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
              Share on X
            </a>
          </div>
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
