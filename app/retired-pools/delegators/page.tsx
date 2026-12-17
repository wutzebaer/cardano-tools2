import { shortenId } from "@cardano/format";
import { isPoolId } from "@cardano/validation";
import { Loading, Notice, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import StrandedDelegators, { PoolChoice } from "../[pool]/StrandedDelegators";
import { getRetiredPools, getStrandedDelegators, totalPerPool } from "../retiredPools";

export const dynamic = "force-dynamic";

/** The addresses of all retired pools are many: only those with at least this much ADA are loaded */
const FLOOR_ADA = 1000;

export const metadata: Metadata = {
  title: "Delegators stranded on retired pools",
  description: "The stake addresses whose pool has retired, across all retired pools: filter them by pool, ADA and activity, and send them a message from your wallet.",
  alternates: { canonical: "/retired-pools/delegators" },
};

type Props = { searchParams: Promise<{ pool?: string | string[] }> };

/** The addresses with the moment they were read: how long ago something was is measured from then */
async function read() {
  const [delegators, retirements] = await Promise.all([getStrandedDelegators(undefined, FLOOR_ADA * 1_000_000).catch(() => null), getRetiredPools().catch(() => [])]);
  return { delegators, retirements, now: Date.now() / 1000 };
}

async function Delegators({ initialPool }: { initialPool: string }) {
  const { delegators, retirements, now } = await read();
  if (!delegators) return <Notice tone="warning">The delegators could not be read. Try again in a minute.</Notice>;
  if (delegators.length === 0) return <Notice>No address with ADA is stranded on a retired pool.</Notice>;
  // only the pools that have an address in the list, the one with the most ADA first
  const loaded = new Set(delegators.map((delegator) => delegator.poolHash));
  const pools: PoolChoice[] = totalPerPool(retirements)
    .filter((pool) => loaded.has(pool.poolHash))
    .sort((a, b) => b.amount - a.amount)
    .map((pool) => ({ poolHash: pool.poolHash, label: `${pool.tickerName ?? shortenId(pool.poolHash, 8)} · retired in epoch ${pool.retiringEpoch}`, ticker: pool.tickerName }));
  return <StrandedDelegators delegators={delegators} now={now} pools={pools} initialPool={loaded.has(initialPool) ? initialPool : ""} floorAda={FLOOR_ADA} />;
}

export default async function Page({ searchParams }: Props) {
  const asked = (await searchParams).pool;
  const pool = typeof asked === "string" && isPoolId(asked) ? asked : "";
  return (
    <>
      <PageHeader title="Stranded delegators" art="retired">
        The retirement of their pool cleared the delegation of these addresses: their ADA earns nothing until they delegate again. All retired pools together, the pool is one filter among the others.
      </PageHeader>
      <div className="flex flex-col gap-6">
        <section className="surface flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-base-content/65">
            Send them a small amount with a message: it shows up in their wallet. <Link href="/retired-pools" className="link">The retired pools</Link>
          </p>
          <a href="#send" className="btn btn-primary btn-sm shrink-0">
            Send to these addresses
          </a>
        </section>
        <Suspense fallback={<Loading>Reading the delegators</Loading>}>
          <Delegators initialPool={pool} />
        </Suspense>
      </div>
    </>
  );
}
