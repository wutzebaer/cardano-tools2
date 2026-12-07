import { currentEpoch } from "@cardano/network";
import { LocalNumber } from "@components/LocalNumber";
import { Loading, Notice, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { ReactNode, Suspense } from "react";
import { getRetiredPools } from "./retiredPools";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Retired Cardano stake pools and the ADA still on them",
  description: "Every Cardano stake pool that has retired or announced it, with the ADA and delegators still on it. ADA delegated to a retired pool earns no rewards.",
  alternates: { canonical: "/retired-pools" },
};

const ada = (lovelace: number) => (
  <>
    <LocalNumber value={Math.round(lovelace / 1_000_000)} /> ₳
  </>
);

function Stat({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="surface flex flex-col gap-1 p-5">
      <p className="text-2xl font-semibold tracking-tight text-brand sm:text-3xl">{value}</p>
      <p className="text-sm text-base-content/65">{label}</p>
    </div>
  );
}

async function List() {
  const pools = await getRetiredPools().catch(() => null);
  if (!pools) return <Notice tone="warning">The retired pools could not be read. Try again in a minute.</Notice>;
  if (pools.length === 0) return <Notice>The list is being put together and is ready within the hour.</Notice>;

  const epoch = currentEpoch();
  const retired = pools.filter((pool) => pool.retiringEpoch <= epoch);
  const lovelace = retired.reduce((sum, pool) => sum + pool.amount, 0);
  const delegators = retired.reduce((sum, pool) => sum + pool.delegators, 0);

  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat value={ada(lovelace)} label="earn no rewards on retired pools" />
        <Stat value={<LocalNumber value={delegators} />} label="stake addresses still delegated to them" />
        <Stat value={<LocalNumber value={retired.length} />} label="retired pools with ADA still on them" />
      </section>

      <div className="surface overflow-x-auto p-2 sm:p-4">
        <table className="table table-sm">
          <thead>
            <tr className="text-xs text-base-content/55">
              <th>Pool</th>
              <th>Retired</th>
              <th className="text-right">Delegators</th>
              <th className="text-right">ADA still on it</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {pools.map((pool) => (
              <tr key={pool.poolHash}>
                <td title={pool.poolHash}>
                  <a href={`https://cexplorer.io/pool/${pool.poolHash}`} target="_blank" rel="noopener noreferrer" className="hover:text-primary hover:underline">
                    {pool.tickerName ? <span className="font-semibold">{pool.tickerName}</span> : <span className="font-mono text-xs">{pool.poolHash.slice(0, 16)}…</span>}
                    {pool.name ? <span className="ml-2 text-base-content/55">{pool.name}</span> : null}
                  </a>
                </td>
                <td className="whitespace-nowrap">{pool.retiringEpoch > epoch ? <span className="text-warning">from epoch {pool.retiringEpoch}</span> : <>epoch {pool.retiringEpoch}</>}</td>
                <td className="text-right tabular-nums">
                  <LocalNumber value={pool.delegators} />
                </td>
                <td className="text-right whitespace-nowrap tabular-nums">{ada(pool.amount)}</td>
                <td className="text-right">
                  <Link href={`/rewards?pool=${pool.poolHash}&stranded=1`} className="link text-xs whitespace-nowrap">
                    Send to delegators
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-base-content/45">
        Updated every hour from the chain. The ADA is what the stake addresses hold now, rewards not withdrawn yet are left out. A pool shown in yellow has announced its retirement and still
        makes blocks until then.
      </p>
    </div>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader title="Retired pools" art="check">
        ADA delegated to a stake pool that has retired earns nothing, and many wallets do not warn about it. These pools have retired or announced it, with the ADA still on them.
      </PageHeader>
      <div className="flex flex-col gap-6">
        <section className="surface flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-base-content/65">Not sure about your own pool? The staking check tells you in seconds, no wallet needed.</p>
          <Link href="/check" className="btn btn-primary btn-sm shrink-0">
            Check my staking
          </Link>
        </section>
        <Suspense fallback={<Loading>Loading retired pools</Loading>}>
          <List />
        </Suspense>
      </div>
    </>
  );
}
