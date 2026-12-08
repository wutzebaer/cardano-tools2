import { currentEpoch } from "@cardano/network";
import { shortenId } from "@cardano/format";
import { isPoolId } from "@cardano/validation";
import { LocalNumber } from "@components/LocalNumber";
import { Loading, Notice, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { ReactNode, Suspense } from "react";
import { getRetiredPools, getStrandedDelegators, StrandedDelegator } from "../retiredPools";
import { readSorting, SortHeader, Sorting, sortRows } from "../sorting";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ pool: string }>; searchParams: Promise<{ sort?: string; dir?: string; epoch?: string }> };

/** The columns to sort by, each with the direction it starts in: the most ADA first by default */
const COLUMNS = { amount: "desc", active: "desc", address: "asc" } as const;
type Column = keyof typeof COLUMNS;
const VALUES: Record<Column, (delegator: StrandedDelegator) => string | number | null> = {
  amount: (delegator) => delegator.amount,
  active: (delegator) => delegator.lastTransaction,
  address: (delegator) => delegator.stakeAddress,
};

const DAY = 24 * 60 * 60;
/** Who signed a transaction within this many days counts as active */
const ACTIVE_DAYS = 180;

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

const pageHref = (poolHash: string, epoch: number, params: Record<string, string> = {}) =>
  `/retired-pools/${poolHash}?${new URLSearchParams({ epoch: String(epoch), ...params })}`;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { poolHash, pool } = await poolOf(params, searchParams);
  const label = pool?.tickerName ?? shortenId(poolHash, 10);
  return {
    title: `Retired pool ${label}: the delegators still on it`,
    description: pool ? `${pool.delegators} stake addresses with ADA were delegated to ${label} when it retired in epoch ${pool.retiringEpoch} and earn nothing since.` : undefined,
    alternates: { canonical: `/retired-pools/${poolHash}` },
  };
}

const ada = (lovelace: number) => (
  <>
    <LocalNumber value={Math.round(lovelace / 1_000_000)} /> ₳
  </>
);

/** How long ago, in the largest unit that fits: the date itself is in the tooltip */
function ago(seconds: number, now: number) {
  const days = Math.floor((now - seconds) / DAY);
  if (days < 1) return "today";
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  if (days < 365) return `${Math.floor(days / 30)} month${days < 60 ? "" : "s"} ago`;
  return `${Math.floor(days / 365)} year${days < 730 ? "" : "s"} ago`;
}

function Stat({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="surface flex flex-col gap-1 p-5">
      <p className="text-2xl font-semibold tracking-tight text-brand sm:text-3xl">{value}</p>
      <p className="text-sm text-base-content/65">{label}</p>
    </div>
  );
}

/** The delegators with the moment they were read: how long ago an address was active is measured from then */
async function readDelegators(poolHash: string, epoch: number) {
  const delegators = await getStrandedDelegators(poolHash).catch(() => null);
  return { delegators: delegators?.filter((delegator) => delegator.retiringEpoch === epoch) ?? null, now: Date.now() / 1000 };
}

async function Delegators({ poolHash, epoch, sorting }: { poolHash: string; epoch: number; sorting: Sorting<Column> }) {
  const { delegators, now } = await readDelegators(poolHash, epoch);
  if (!delegators) return <Notice tone="warning">The delegators could not be read. Try again in a minute.</Notice>;
  if (delegators.length === 0) return <Notice>No address with ADA is stranded on this pool.</Notice>;

  const isActive = (delegator: StrandedDelegator) => delegator.lastTransaction != null && now - delegator.lastTransaction < ACTIVE_DAYS * DAY;
  const active = delegators.filter(isActive);
  const sorted = sortRows(delegators, sorting.dir, VALUES[sorting.key]);
  const href = (sort: Column, dir: string) => pageHref(poolHash, epoch, sort === "amount" && dir === "desc" ? {} : { sort, dir });
  const header = (column: Column, label: string, align?: "right") => (
    <SortHeader column={column} sorting={sorting} columns={COLUMNS} href={href} align={align}>
      {label}
    </SortHeader>
  );

  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat value={<LocalNumber value={delegators.length} />} label="stranded addresses with ADA" />
        <Stat value={ada(delegators.reduce((sum, delegator) => sum + delegator.amount, 0))} label="earn nothing there" />
        <Stat value={<LocalNumber value={active.length} />} label={`signed a transaction in the last ${ACTIVE_DAYS} days`} />
      </section>

      <div className="surface p-2 sm:p-4">
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr className="text-xs text-base-content/55">
                {header("address", "Stake address")}
                {header("amount", "ADA", "right")}
                {header("active", "Last own transaction", "right")}
              </tr>
            </thead>
            <tbody>
              {sorted.map((delegator) => (
                <tr key={delegator.stakeAddress} className={isActive(delegator) ? "" : "text-base-content/55"}>
                  <td className="font-mono text-xs" title={delegator.stakeAddress}>
                    <Link href={`/my?address=${delegator.stakeAddress}`} className="hover:text-primary hover:underline">
                      {shortenId(delegator.stakeAddress, 10)}
                    </Link>
                  </td>
                  <td className="text-right whitespace-nowrap tabular-nums">{ada(delegator.amount)}</td>
                  <td className="text-right whitespace-nowrap" title={delegator.lastTransaction ? new Date(delegator.lastTransaction * 1000).toISOString().slice(0, 10) : undefined}>
                    {delegator.lastTransaction ? ago(delegator.lastTransaction, now) : "never"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-base-content/45">
        The last own transaction is when the address last spent one of its outputs, so its owner signed it; ADA sent to it does not count. Greyed out: nothing signed in the last {ACTIVE_DAYS} days. Updated once per epoch.
      </p>
    </div>
  );
}

export default async function Page({ params, searchParams }: Props) {
  const { poolHash, pool, others } = await poolOf(params, searchParams);
  const sorting = readSorting(await searchParams, COLUMNS);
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
                , stranding other addresses. The button sends to all of them.
              </>
            ) : null}
          </p>
          <Link href={`/rewards?pool=${poolHash}&stranded=1`} className="btn btn-primary btn-sm shrink-0">
            Send to these addresses
          </Link>
        </section>
        <Suspense fallback={<Loading>Reading the delegators</Loading>}>
          <Delegators key={pool.retiringEpoch} poolHash={poolHash} epoch={pool.retiringEpoch} sorting={sorting} />
        </Suspense>
      </div>
    </>
  );
}
