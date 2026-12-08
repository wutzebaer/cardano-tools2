import { currentEpoch } from "@cardano/network";
import { shortenId } from "@cardano/format";
import { isPoolId } from "@cardano/validation";
import { Loading, Notice, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getRetiredPools, getStrandedDelegators } from "../retiredPools";
import StrandedDelegators from "./StrandedDelegators";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ pool: string }>; searchParams: Promise<{ epoch?: string }> };

/**
 * The retirement shown: a pool can retire more than once, each time stranding its delegators of then. ?epoch= picks
 * one, else the latest; the others are linked.
 */
async function poolOf(params: Props["params"], searchParams: Props["searchParams"]) {
  const poolHash = decodeURIComponent((await params).pool);
  if (!isPoolId(poolHash)) return { poolHash, pool: undefined, others: [] };
  const epoch = Number((await searchParams).epoch);
  const retirements = (await getRetiredPools().catch(() => [])).filter((item) => item.poolHash === poolHash);
  const pool = retirements.find((item) => item.retiringEpoch === epoch) ?? retirements[0];
  return { poolHash, pool, others: retirements.filter((item) => item !== pool) };
}

const pageHref = (poolHash: string, epoch: number) => `/retired-pools/${poolHash}?epoch=${epoch}`;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { poolHash, pool } = await poolOf(params, searchParams);
  const label = pool?.tickerName ?? shortenId(poolHash, 10);
  return {
    title: `Retired pool ${label}: the delegators still on it`,
    description: pool ? `${pool.delegators} stake addresses with ADA were delegated to ${label} when it retired in epoch ${pool.retiringEpoch} and earn nothing since.` : undefined,
    alternates: { canonical: `/retired-pools/${poolHash}` },
  };
}

/** The delegators with the moment they were read: how long ago an address was active is measured from then */
async function readDelegators(poolHash: string, epoch: number) {
  const delegators = await getStrandedDelegators(poolHash).catch(() => null);
  return { delegators: delegators?.filter((delegator) => delegator.retiringEpoch === epoch) ?? null, now: Date.now() / 1000 };
}

async function Delegators({ poolHash, epoch }: { poolHash: string; epoch: number }) {
  const { delegators, now } = await readDelegators(poolHash, epoch);
  if (!delegators) return <Notice tone="warning">The delegators could not be read. Try again in a minute.</Notice>;
  if (delegators.length === 0) return <Notice>No address with ADA is stranded on this pool.</Notice>;
  return <StrandedDelegators delegators={delegators} now={now} />;
}

export default async function Page({ params, searchParams }: Props) {
  const { poolHash, pool, others } = await poolOf(params, searchParams);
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
  return (
    <>
      <PageHeader title={pool.tickerName ? `${pool.tickerName}${pool.name ? ` · ${pool.name}` : ""}` : shortenId(poolHash, 10)} art="check">
        {upcoming
          ? `Retires when epoch ${pool.retiringEpoch} starts. From then on, the ADA of these addresses earns nothing until they delegate again.`
          : `Retired in epoch ${pool.retiringEpoch}. Its retirement cleared the delegation of these addresses: their ADA earns nothing until they delegate again.`}
      </PageHeader>
      <div className="flex flex-col gap-6">
        <section className="surface flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-base-content/65">
            Send them a small amount with a message: it shows up in their wallet. <Link href="/retired-pools" className="link">All retired pools</Link> ·{" "}
            <a href={`https://cexplorer.io/pool/${poolHash}`} target="_blank" rel="noopener noreferrer" className="link">
              Pool on cexplorer
            </a>
            {others.length > 0 ? (
              <>
                <br />
                It also retired in epoch{others.length > 1 ? "s" : ""}{" "}
                {others.map((other, index) => (
                  <span key={other.retiringEpoch}>
                    {index > 0 ? ", " : ""}
                    <Link href={pageHref(poolHash, other.retiringEpoch)} className="link">
                      {other.retiringEpoch}
                    </Link>
                  </span>
                ))}
                , stranding other addresses.
              </>
            ) : null}
          </p>
          <a href="#send" className="btn btn-primary btn-sm shrink-0">
            Send to these addresses
          </a>
        </section>
        <Suspense fallback={<Loading>Reading the delegators</Loading>}>
          <Delegators key={pool.retiringEpoch} poolHash={poolHash} epoch={pool.retiringEpoch} />
        </Suspense>
      </div>
    </>
  );
}
