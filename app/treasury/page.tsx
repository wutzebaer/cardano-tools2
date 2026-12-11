import { getTreasury } from "@cardano/dbsync";
import { epochStartUnix, explorerTxUrl } from "@cardano/network";
import { LocalNumber, LocalShort } from "@components/LocalNumber";
import { Loading, Notice, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { ReactNode, Suspense } from "react";
import { readSorting, SortHeader, Sorting, sortRows } from "../retired-pools/sorting";
import { balanceChart, INITIAL_RESERVES, reservesLeftShare, sharePercent, spendingsByYear, TreasuryEpoch, TreasurySpending, treasuryTotals } from "./treasuryFacts";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cardano treasury: balance and every withdrawal so far",
  description: "How much ADA the Cardano treasury holds, how much of everything it ever received is still there, and a list of every payment made out of it.",
  alternates: { canonical: "/treasury" },
};

/** The columns the payments of a year can be sorted by, each with the direction it starts in: the latest first by default */
const COLUMNS = { date: "desc", title: "asc", recipients: "desc", amount: "desc" } as const;
type Column = keyof typeof COLUMNS;
const spendingTitle = (spending: TreasurySpending) => (spending.kind === "vote" ? (spending.title ?? "Treasury withdrawal without a title") : "Transfer by the founding entities");
const VALUES: Record<Column, (spending: TreasurySpending) => string | number> = {
  date: (spending) => spending.time,
  title: (spending) => spendingTitle(spending).toLowerCase(),
  recipients: (spending) => spending.recipients,
  amount: (spending) => spending.amount,
};
/** The page in an order, leaving out what is the default */
const pageHref = (sort: Column, dir: string) => (sort === "date" && dir === "desc" ? "/treasury" : `/treasury?sort=${sort}&dir=${dir}`);

/** Amounts here run into the billions: in short, 1.44B, with the exact ADA on hover */
const ada = (lovelace: number) => (
  <>
    <LocalShort value={Math.round(lovelace / 1_000_000)} /> ₳
  </>
);

const day = (unixSeconds: number) => new Date(unixSeconds * 1000).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" });

function Stat({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="surface flex flex-col gap-1 p-5">
      <p className="text-2xl font-semibold tracking-tight whitespace-nowrap text-brand sm:text-3xl">{value}</p>
      <p className="text-sm text-base-content/65">{label}</p>
    </div>
  );
}

function Legend({ color, label, value }: { color: string; label: string; value: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-sm">
      <span className={`size-3 shrink-0 rounded-sm ${color}`} />
      <span className="text-base-content/65">{label}</span>
      <span className="font-semibold whitespace-nowrap tabular-nums">{value}</span>
    </p>
  );
}

const CHART_WIDTH = 800;
const CHART_HEIGHT = 200;

/** The balance since the treasury began, a line per epoch with the years below. */
function BalanceChart({ history }: { history: TreasuryEpoch[] }) {
  const chart = balanceChart(history, CHART_WIDTH, CHART_HEIGHT);
  if (!chart) return null;
  const first = history[0].epoch;
  const last = history[history.length - 1].epoch;
  const startUnix = epochStartUnix(first);
  const endUnix = epochStartUnix(last);
  const years: { year: number; share: number }[] = [];
  for (let year = new Date(startUnix * 1000).getUTCFullYear() + 1; Date.UTC(year, 0, 1) / 1000 <= endUnix; year++) {
    years.push({ year, share: (Date.UTC(year, 0, 1) / 1000 - startUnix) / (endUnix - startUnix) });
  }
  const billions = chart.max / 1e15;
  return (
    <section className="surface flex flex-col gap-3 p-5">
      <h2 className="font-semibold">Balance since the treasury began</h2>
      <div className="flex gap-2">
        <div className="flex flex-col justify-between text-right text-xs text-base-content/45 tabular-nums">
          <span>{billions} B ₳</span>
          <span>{billions / 2} B ₳</span>
          <span>0</span>
        </div>
        <div className="min-w-0 flex-1">
          <svg viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`} preserveAspectRatio="none" className="h-44 w-full" role="img" aria-label="Balance of the Cardano treasury per epoch">
            <defs>
              <linearGradient id="treasury-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#22d3ee" stopOpacity="0.35" />
                <stop offset="1" stopColor="#22d3ee" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {[0, 0.5, 1].map((share) => (
              <line key={share} x1="0" x2={CHART_WIDTH} y1={CHART_HEIGHT * share} y2={CHART_HEIGHT * share} stroke="currentColor" strokeOpacity="0.12" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={chart.area} fill="url(#treasury-fill)" />
            <path d={chart.line} fill="none" stroke="#22d3ee" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="relative mt-1 h-4 text-xs text-base-content/45">
            {years.map(({ year, share }) => (
              <span key={year} className="absolute -translate-x-1/2" style={{ left: `${share * 100}%` }}>
                {year}
              </span>
            ))}
          </div>
        </div>
      </div>
      <p className="text-xs text-base-content/45">Each step down is a payment out of the treasury. In between it grows every epoch by a fifth of the rewards and transaction fees.</p>
    </section>
  );
}

function SpendingRow({ spending }: { spending: TreasurySpending }) {
  const voted = spending.kind === "vote";
  const href = voted ? `https://gov.tools/governance_actions/${spending.txHash}#${spending.index}` : spending.txHash ? explorerTxUrl(spending.txHash) : null;
  const title = spendingTitle(spending);
  return (
    <tr>
      <td className="whitespace-nowrap text-base-content/65">{day(spending.time)}</td>
      <td className="min-w-64">
        {href ? (
          <Link href={href} target="_blank" rel="noopener noreferrer" className="hover:text-primary hover:underline">
            {title}
          </Link>
        ) : (
          title
        )}
        <span className="ml-2 text-xs whitespace-nowrap text-base-content/45">
          {voted ? "voted" : "before governance"} · epoch {spending.epoch}
        </span>
      </td>
      <td className="text-right tabular-nums">
        <LocalNumber value={spending.recipients} />
      </td>
      <td className="text-right font-semibold whitespace-nowrap tabular-nums">{ada(spending.amount)}</td>
    </tr>
  );
}

async function Treasury({ sorting }: { sorting: Sorting<Column> }) {
  const treasury = await getTreasury().catch(() => null);
  if (!treasury) return <Notice tone="warning">The treasury could not be read. Try again in a minute.</Notice>;

  const totals = treasuryTotals(treasury.balance, treasury.spendings);
  const years = spendingsByYear(treasury.spendings);
  const left = sharePercent(totals.leftShare);
  const reservesLeft = sharePercent(reservesLeftShare(treasury.reserves));
  const header = (column: Column, label: string, align?: "right") => (
    <SortHeader column={column} sorting={sorting} columns={COLUMNS} href={pageHref} align={align}>
      {label}
    </SortHeader>
  );
  const share = (lovelace: number) => `${(totals.received > 0 ? (lovelace / totals.received) * 100 : 0).toFixed(2)}%`;

  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat value={ada(treasury.balance)} label={`in the treasury at the start of epoch ${treasury.epoch}`} />
        <Stat value={ada(totals.spent)} label="paid out of it so far" />
        <Stat value={<LocalNumber value={treasury.spendings.length} />} label="payments since 2020" />
      </section>

      <section className="surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">
            <span className="text-brand">{left}%</span> of everything the treasury ever received is still there
          </h2>
          <p className="text-sm text-base-content/65">Received in total: {ada(totals.received)}</p>
        </div>
        {/* the glowing part is what is left; what was paid out follows in two greys */}
        <div className="relative flex h-2.5 w-full rounded-full bg-[#1a1d22]" role="img" aria-label={`${left}% of the ADA the treasury received is still in it`}>
          <div className="h-full rounded-l-full bg-linear-to-r from-cyan-deep to-primary shadow-[0_0_18px_rgb(34_211_238/0.55)]" style={{ width: share(treasury.balance) }} />
          <div className="h-full bg-base-content/45" style={{ width: share(totals.voted) }} />
          <div className="h-full rounded-r-full bg-base-content/20" style={{ width: share(totals.transferred) }} />
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Legend color="bg-primary" label="Still in the treasury" value={ada(treasury.balance)} />
          <Legend color="bg-base-content/45" label="Paid out after a vote" value={ada(totals.voted)} />
          <Legend color="bg-base-content/20" label="Paid out before governance" value={ada(totals.transferred)} />
        </div>
      </section>

      <BalanceChart history={treasury.history} />

      <section className="surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">
            <span className="text-brand">{reservesLeft}%</span> of the reserves are still left
          </h2>
          <p className="text-sm text-base-content/65">At the start: {ada(INITIAL_RESERVES)}</p>
        </div>
        <div className="bar h-2.5" role="img" aria-label={`${reservesLeft}% of the reserves of Cardano are still left`}>
          <div className="bar-fill" style={{ width: `${(reservesLeftShare(treasury.reserves) * 100).toFixed(2)}%` }} />
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          <Legend color="bg-primary" label="Still in the reserves" value={ada(treasury.reserves)} />
          <Legend color="bg-base-300" label="Handed out so far" value={ada(INITIAL_RESERVES - treasury.reserves)} />
        </div>
        <p className="text-xs text-base-content/45">
          The reserves are the ADA that is not in circulation yet. They were filled once, when Cardano started, and only shrink: every epoch a small part of them becomes staking rewards, and a fifth of that goes to the treasury. So the treasury is fed by the reserves, not the other way
          round.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Everything paid out of the treasury</h2>
        {years.map((year) => (
          <div key={year.year} className="surface overflow-x-auto p-2 sm:p-4">
            <div className="flex items-baseline justify-between gap-3 px-3 py-2">
              <h3 className="font-semibold">{year.year}</h3>
              <p className="text-sm text-base-content/65">
                {year.spendings.length} {year.spendings.length === 1 ? "payment" : "payments"} · <span className="font-semibold text-base-content">{ada(year.amount)}</span>
              </p>
            </div>
            <table className="table table-sm">
              <thead>
                <tr className="text-xs text-base-content/55">
                  {header("date", "Date")}
                  {header("title", "What for")}
                  {header("recipients", "Recipients", "right")}
                  {header("amount", "Amount", "right")}
                </tr>
              </thead>
              <tbody>
                {sortRows(year.spendings, sorting.dir, VALUES[sorting.key]).map((spending) => (
                  <SpendingRow key={`${spending.kind}-${spending.epoch}-${spending.txHash ?? ""}-${spending.index ?? ""}`} spending={spending} />
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </section>

      <p className="text-xs text-base-content/45">
        Read from the chain, updated within the hour. The balance is what the treasury held when epoch {treasury.epoch} began. A withdrawal that was voted on counts from the epoch it took effect in, and its title is the one its authors gave it. Before governance was on chain, ADA
        left the treasury by transfers that the founding entities signed with the genesis keys; the transfers of an epoch are one line here, with the number of stake addresses they went to. A withdrawal that is still being voted on is on the{" "}
        <Link href="/votes" className="link">
          governance page
        </Link>
        .
      </p>
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ sort?: string; dir?: string }> }) {
  const sorting = readSorting(await searchParams, COLUMNS);
  return (
    <>
      <PageHeader title="Cardano treasury" art="treasury">
        A fifth of all rewards and fees goes into the treasury of Cardano, and ADA holders decide by vote what it is spent on. This is what it holds and every payment made out of it so far.
      </PageHeader>
      <Suspense fallback={<Loading>Loading the treasury</Loading>}>
        <Treasury sorting={sorting} />
      </Suspense>
    </>
  );
}
