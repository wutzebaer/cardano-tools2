import { currentEpoch } from "@cardano/network";
import { LocalNumber } from "@components/LocalNumber";
import { inputClass, Loading, Notice, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { ReactNode, Suspense } from "react";
import { getRetiredPools, RetiredPool, totalPerPool } from "./retiredPools";
import { readSorting, SortHeader, Sorting, sortRows } from "./sorting";

export const dynamic = "force-dynamic";

/** The columns to sort by, each with the direction it starts in: the latest retirement first by default */
const COLUMNS = { epoch: "desc", pool: "asc", delegators: "desc", amount: "desc" } as const;
type Column = keyof typeof COLUMNS;
const VALUES: Record<Column, (pool: RetiredPool) => string | number | null> = {
  epoch: (pool) => pool.retiringEpoch,
  pool: (pool) => (pool.tickerName ?? pool.name ?? pool.poolHash).toLowerCase(),
  delegators: (pool) => pool.delegators,
  amount: (pool) => pool.amount,
};
/** The page with an order and a minimum of ADA still on a pool, leaving out what is the default */
function pageHref(sort: Column, dir: string, minAda: number) {
  const params = new URLSearchParams();
  if (sort !== "epoch" || dir !== "desc") {
    params.set("sort", sort);
    params.set("dir", dir);
  }
  if (minAda > 0) params.set("min", String(minAda));
  const query = params.toString();
  return query ? `/retired-pools?${query}` : "/retired-pools";
}

type Props = { searchParams: Promise<{ sort?: string; dir?: string; min?: string }> };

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

async function List({ sorting, minAda }: { sorting: Sorting<Column>; minAda: number }) {
  const pools = await getRetiredPools().catch(() => null);
  if (!pools) return <Notice tone="warning">The retired pools could not be read. Try again in a minute.</Notice>;
  if (pools.length === 0) return <Notice>The list is being put together and is ready within the hour.</Notice>;

  const epoch = currentEpoch();
  // the figures count each retirement that has taken effect, the table one line per pool with all of them
  const retired = pools.filter((pool) => pool.retiringEpoch <= epoch);
  const lovelace = retired.reduce((sum, pool) => sum + pool.amount, 0);
  const delegators = retired.reduce((sum, pool) => sum + pool.delegators, 0);
  const retiredPools = new Set(retired.map((pool) => pool.poolHash)).size;
  const totals = totalPerPool(pools);

  const shown = totals.filter((pool) => pool.amount >= minAda * 1_000_000);
  const sorted = sortRows(shown, sorting.dir, VALUES[sorting.key]);
  const href = (sort: Column, dir: string) => pageHref(sort, dir, minAda);
  const header = (column: Column, label: string, align?: "right") => (
    <SortHeader column={column} sorting={sorting} columns={COLUMNS} href={href} align={align}>
      {label}
    </SortHeader>
  );

  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat value={ada(lovelace)} label="earn no rewards on retired pools" />
        <Stat value={<LocalNumber value={delegators} />} label="stake addresses still delegated to them" />
        <Stat value={<LocalNumber value={retiredPools} />} label="retired pools with ADA still on them" />
      </section>

      <form action="/retired-pools" className="surface flex flex-wrap items-end gap-3 p-5">
        {sorting.key !== "epoch" || sorting.dir !== "desc" ? (
          <>
            <input type="hidden" name="sort" value={sorting.key} />
            <input type="hidden" name="dir" value={sorting.dir} />
          </>
        ) : null}
        <label className="flex w-56 flex-col gap-1.5 text-sm">
          <span className="text-base-content/65">Minimum ₳ still on the pool</span>
          <input className={inputClass} type="number" name="min" min="0" step="1" defaultValue={minAda || ""} placeholder="0" />
        </label>
        <button type="submit" className="btn btn-sm border-line bg-base-300">
          Filter
        </button>
        <p className="text-sm text-base-content/55">
          <LocalNumber value={shown.length} /> of <LocalNumber value={totals.length} /> pools shown
        </p>
        <p className="ml-auto text-sm text-base-content/65">
          Current epoch <span className="font-semibold text-base-content">{epoch}</span>
        </p>
      </form>

      <div className="surface overflow-x-auto p-2 sm:p-4">
        <table className="table table-sm">
          <thead>
            <tr className="text-xs text-base-content/55">
              {header("pool", "Pool")}
              {header("epoch", "Retired")}
              {header("delegators", "Delegators", "right")}
              {header("amount", "ADA still on it", "right")}
              <th />
            </tr>
          </thead>
          <tbody>
            {sorted.map((pool) => (
              <tr key={pool.poolHash}>
                <td title={pool.poolHash}>
                  <Link href={`/retired-pools/${pool.poolHash}`} className="hover:text-primary hover:underline">
                    {pool.tickerName ? <span className="font-semibold">{pool.tickerName}</span> : <span className="font-mono text-xs">{pool.poolHash.slice(0, 16)}…</span>}
                    {pool.name ? <span className="ml-2 text-base-content/55">{pool.name}</span> : null}
                  </Link>
                </td>
                <td className="whitespace-nowrap">
                  {pool.retiringEpoch > epoch ? <span className="text-warning">from epoch {pool.retiringEpoch}</span> : <>epoch {pool.retiringEpoch}</>}
                  {pool.earlierEpochs.length > 0 ? <span className="text-base-content/45"> · also {pool.earlierEpochs.join(", ")}</span> : null}
                </td>
                <td className="text-right tabular-nums">
                  <LocalNumber value={pool.delegators} />
                </td>
                <td className="text-right whitespace-nowrap tabular-nums">{ada(pool.amount)}</td>
                <td className="text-right">
                  <Link href={`/retired-pools/${pool.poolHash}#send`} className="link text-xs whitespace-nowrap">
                    Send to delegators
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 ? <p className="px-3 py-2 text-sm text-base-content/55">No pool has that much ADA still on it.</p> : null}
      </div>
      <p className="text-xs text-base-content/45">
        Updated from the chain once per epoch, when it begins. The ADA is what the stake addresses held then, rewards not withdrawn yet are left out. A pool shown in yellow has announced its retirement and still makes blocks until then. “Also” names earlier retirements of a pool that registered again: their addresses are counted in, they are stranded as well.
      </p>
    </div>
  );
}

export default async function Page({ searchParams }: Props) {
  const params = await searchParams;
  const sorting = readSorting(params, COLUMNS);
  const min = Number(params.min);
  const minAda = Number.isFinite(min) && min > 0 ? min : 0;
  return (
    <>
      <PageHeader title="Retired pools" art="retired">
        ADA delegated to a stake pool that has retired earns nothing, and many wallets do not warn about it. These pools have retired or announced it, with the ADA still on them.
      </PageHeader>
      <div className="flex flex-col gap-6">
        <section className="surface flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-base-content/65">
            Not sure about your own pool? The staking check tells you in seconds, no wallet needed. Want to warn the others?{" "}
            <Link href="/retired-pools/delegators" className="link">
              The delegators of all retired pools
            </Link>{" "}
            in one list.
          </p>
          <Link href="/check" className="btn btn-primary btn-sm shrink-0">
            Check my staking
          </Link>
        </section>
        <Suspense fallback={<Loading>Loading retired pools</Loading>}>
          <List sorting={sorting} minAda={minAda} />
        </Suspense>
      </div>
    </>
  );
}
