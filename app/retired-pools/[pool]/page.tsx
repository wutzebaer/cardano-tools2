import { getPoolCheck } from "@cardano/dbsync";
import { currentEpoch } from "@cardano/network";
import { shortenId } from "@cardano/format";
import { isPoolId } from "@cardano/validation";
import { Loading, Notice, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getPoolDelegators, getRetiredPools, getStrandedDelegators, totalPerPool } from "../retiredPools";
import StrandedDelegators from "./StrandedDelegators";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ pool: string }> };

/** The pool with all its retirements together: a pool that registered again after one can retire once more */
async function poolOf(params: Props["params"]) {
  const poolHash = decodeURIComponent((await params).pool);
  if (!isPoolId(poolHash)) return { poolHash, pool: undefined };
  const retirements = (await getRetiredPools().catch(() => [])).filter((item) => item.poolHash === poolHash);
  return { poolHash, pool: totalPerPool(retirements)[0] };
}

/** A pool that has announced no retirement, null for one that has or that does not exist */
async function activePool(poolHash: string) {
  if (!isPoolId(poolHash)) return null;
  const check = await getPoolCheck(poolHash).catch(() => null);
  return check && check.retiringEpoch == null ? check : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { poolHash, pool } = await poolOf(params);
  if (!pool) {
    const active = await activePool(poolHash);
    // reached by its address only: no page for the search engines
    return { title: active ? `The delegators of ${active.ticker ?? shortenId(poolHash, 10)}` : "Retired pool", robots: { index: false } };
  }
  const label = pool.tickerName ?? shortenId(poolHash, 10);
  return {
    title: `Retired pool ${label}: the delegators still on it`,
    description: `${pool.delegators} stake addresses with ADA are still on ${label}, which retired in epoch ${pool.retiringEpoch}: they earn nothing until they delegate again.`,
    alternates: { canonical: `/retired-pools/${poolHash}` },
  };
}

/** The delegators with the moment they were read: how long ago an address was active is measured from then */
async function readDelegators(poolHash: string) {
  const delegators = await getStrandedDelegators(poolHash).catch(() => null);
  return { delegators, now: Date.now() / 1000 };
}

/** The delegators of a pool that goes on: its operator may have said elsewhere that it will retire */
async function ActiveDelegators({ poolHash, ticker, total }: { poolHash: string; ticker: string | null; total: number }) {
  const { delegators, now } = await readActive(poolHash);
  if (!delegators) return <Notice tone="warning">The delegators could not be read. Try again in a minute.</Notice>;
  if (delegators.length === 0) return <Notice>No address with ADA delegates to this pool.</Notice>;
  return (
    <>
      {total > ACTIVE_LISTED ? <Notice>This pool has {total.toLocaleString("en-US")} delegators: the {ACTIVE_LISTED.toLocaleString("en-US")} largest are loaded.</Notice> : null}
      <StrandedDelegators delegators={delegators} now={now} ticker={ticker} />
    </>
  );
}

/** The API lists at most this many delegators of a pool that goes on */
const ACTIVE_LISTED = 3000;

async function readActive(poolHash: string) {
  const delegators = await getPoolDelegators(poolHash).catch(() => null);
  return { delegators, now: Date.now() / 1000 };
}

async function Delegators({ poolHash, ticker }: { poolHash: string; ticker: string | null }) {
  const { delegators, now } = await readDelegators(poolHash);
  if (!delegators) return <Notice tone="warning">The delegators could not be read. Try again in a minute.</Notice>;
  if (delegators.length === 0) return <Notice>No address with ADA is stranded on this pool.</Notice>;
  return <StrandedDelegators delegators={delegators} now={now} ticker={ticker} />;
}

export default async function Page({ params }: Props) {
  const { poolHash, pool } = await poolOf(params);
  const active = pool ? null : await activePool(poolHash);
  if (active) {
    return (
      <>
        <PageHeader title={active.ticker ? `${active.ticker}${active.name ? ` · ${active.name}` : ""}` : shortenId(poolHash, 10)} art="retired">
          This pool has not announced a retirement on the chain: it still works, and its delegators still earn rewards. Write to them only if you know that it will close.
        </PageHeader>
        <div className="flex flex-col gap-6">
          <Suspense fallback={<Loading>Reading the delegators, this can take half a minute</Loading>}>
            <ActiveDelegators poolHash={poolHash} ticker={active.ticker ?? null} total={active.delegators} />
          </Suspense>
        </div>
      </>
    );
  }
  if (!pool) {
    return (
      <>
        <PageHeader title="Retired pool" compact />
        <Notice tone="warning">
          {isPoolId(poolHash) ? "This pool has not retired, or nothing is stranded on it." : "This is not a pool id."} See all on <Link href="/retired-pools" className="link">retired pools</Link>.
        </Notice>
      </>
    );
  }

  const upcoming = pool.retiringEpoch > currentEpoch();
  const earlier = pool.earlierEpochs.length > 0 ? ` It retired before in epoch ${pool.earlierEpochs.join(" and ")} and registered again: the addresses that were on it then are stranded since and listed too.` : "";
  return (
    <>
      <PageHeader title={pool.tickerName ? `${pool.tickerName}${pool.name ? ` · ${pool.name}` : ""}` : shortenId(poolHash, 10)} art="retired">
        {upcoming
          ? `Retires when epoch ${pool.retiringEpoch} starts. From then on, the ADA of its delegators earns nothing until they delegate again.${earlier}`
          : `Retired in epoch ${pool.retiringEpoch}. Its retirement cleared the delegation of these addresses: their ADA earns nothing until they delegate again.${earlier}`}
      </PageHeader>
      <div className="flex flex-col gap-6">
        <section className="surface flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-base-content/65">
            Send them a small amount with a message: it shows up in their wallet. <Link href="/retired-pools" className="link">All retired pools</Link> ·{" "}
            <Link href={`/retired-pools/delegators?pool=${poolHash}`} className="link">
              With the delegators of other pools
            </Link>{" "}
            ·{" "}
            <a href={`https://cexplorer.io/pool/${poolHash}`} target="_blank" rel="noopener noreferrer" className="link">
              Pool on cexplorer
            </a>
          </p>
          <a href="#send" className="btn btn-primary btn-sm shrink-0">
            Send to these addresses
          </a>
        </section>
        <Suspense fallback={<Loading>Reading the delegators</Loading>}>
          <Delegators poolHash={poolHash} ticker={pool.tickerName} />
        </Suspense>
      </div>
    </>
  );
}
