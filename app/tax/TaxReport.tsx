"use client";

import { useBrowserFormat } from "@components/useBrowserFormat";
import { answered } from "@cardano/answer";
import { NETWORK } from "@cardano/network";
import { formatAda, formatLocale } from "@cardano/format";
import { ConnectWalletButton, Field, Notice, secondaryButtonClass, textareaClass, Clearable } from "@components/ui";
import { useHandle, useHandles } from "@components/useHandles";
import { useWallet } from "@components/useWallet";
import { ArrowDownTrayIcon, PrinterIcon } from "@heroicons/react/24/outline";
import { useMemo, useState } from "react";
import { Currency, loadStatement, StatementRow } from "../statement/loadStatement";
import { downloadCsv, formatFiat, useLoadOnce, usePrices } from "../statement/pricedReport";
import { priceAt } from "../statement/statement";
import { isPaid, monthCsv, monthTotals, rewardCsv, rewardEntries, yearCoverage, yearTotals } from "./rewardReport";

const formatDay = (isoTime: string) => new Date(isoTime).toLocaleDateString(undefined, { dateStyle: "medium" });

/** "March 2026" for `2026-03` */
const formatMonth = (month: string) => new Date(Number(month.slice(0, 4)), Number(month.slice(5)) - 1, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });

export default function TaxReport() {
  useBrowserFormat();
  const { wallet, connect, connecting } = useWallet();
  // null until something is typed: the field then holds the connected wallet
  const [typed, setInput] = useState<string | null>(null);
  const walletHandle = useHandle(wallet?.stakeAddress);
  const input = typed ?? (walletHandle || wallet?.stakeAddress || "");
  // without prices the rewards themselves are still worth listing
  const { currency, setCurrency, prices, priceError, ensurePrices } = usePrices();
  const [loaded, setLoaded] = useState<{ rows: StatementRow[]; addresses: string[]; at: number } | null>(null);
  // on the printed report the handle stands next to the address, which is what counts as the proof
  const reportHandles = useHandles(loaded?.addresses ?? []);
  const [loading, setLoading] = useState(false);
  const [year, setYear] = useState<number | null>(null);

  // an emptied field stands for the connected wallet
  const addresses = useMemo(() => [...new Set((input.trim() || walletHandle || wallet?.stakeAddress || "").split(/[\s,;]+/).filter(Boolean))], [input, wallet, walletHandle]);

  const load = async () => {
    setLoading(true);
    try {
      const [rows] = await Promise.all([answered(loadStatement(addresses)), ensurePrices(currency)]);
      setLoaded({ rows, addresses, at: Date.now() / 1000 });
      setYear(null);
    } finally {
      setLoading(false);
    }
  };

  // a connected wallet gets its report without a click; whoever wants another address clears the field and types it
  useLoadOnce(Boolean(wallet) && typed === null && !loaded, load);

  const changeCurrency = (next: Currency) => {
    setCurrency(next);
    if (loaded) ensurePrices(next);
  };

  const entries = useMemo(() => {
    if (!loaded) return [];
    const points = prices[currency] ?? [];
    // rewards that are calculated but not paid out yet belong to no year
    return rewardEntries(loaded.rows, (unix) => priceAt(points, unix), NETWORK.epochSeconds).filter((entry) => isPaid(entry, loaded.at));
  }, [loaded, prices, currency]);
  const totals = useMemo(() => yearTotals(entries), [entries]);
  const shownYear = year ?? totals[0]?.year;
  const shown = entries.filter((entry) => new Date(entry.payoutTime).getFullYear() === shownYear).reverse();
  const shownTotal = totals.find((total) => total.year === shownYear);
  // read once, in the browser: the report only shows after the reader asked for it
  const [nowUnix] = useState(() => Date.now() / 1000);
  const coverage = shownYear == null ? null : yearCoverage(shownYear, nowUnix, NETWORK.epochAnchorUnix - NETWORK.epochAtAnchor * NETWORK.epochSeconds, NETWORK.epochSeconds);
  const months = useMemo(() => (shownYear == null ? [] : monthTotals(entries, shownYear)), [entries, shownYear]);

  return (
    <div className="flex flex-col gap-6">
      <div className="surface flex flex-col gap-4 p-5 print:hidden">
        <Field label="Stake addresses or $handles, one per line" hint="Rewards belong to stake addresses. Several addresses are merged into one report.">
          <Clearable value={input} onClear={() => setInput("")}>
            <textarea className={`${textareaClass} font-mono text-xs`} rows={2} value={input} onChange={(e) => setInput(e.target.value)} placeholder="stake1…" />
          </Clearable>
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          {addresses.length === 0 && !wallet ? (
            // nothing to report on yet: the wallet is the quickest way to an address. Once connected it is loaded right away.
            <ConnectWalletButton
              busy={connecting}
              onClick={() => {
                setInput(null);
                connect();
              }}
            />
          ) : (
            <button className="btn btn-primary" onClick={load} disabled={addresses.length === 0 || loading}>
              {loading ? <span className="loading loading-spinner loading-xs" /> : null}
              Create report
            </button>
          )}
          <select className="select w-24 border-line bg-base-300" value={currency} onChange={(e) => changeCurrency(e.target.value as Currency)} aria-label="Currency">
            <option>EUR</option>
            <option>USD</option>
          </select>
          {entries.length > 0 ? (
            <div className="flex flex-wrap gap-2 sm:ml-auto">
              <button className={secondaryButtonClass} onClick={() => downloadCsv(`cardano-staking-rewards-${shownYear}-${currency}.csv`, rewardCsv([...shown].reverse(), currency))}>
                <ArrowDownTrayIcon className="size-4" />
                CSV {shownYear}
              </button>
              <button className={secondaryButtonClass} onClick={() => downloadCsv(`cardano-staking-rewards-${shownYear}-by-month-${currency}.csv`, monthCsv(months, currency))}>
                <ArrowDownTrayIcon className="size-4" />
                CSV months {shownYear}
              </button>
              <button className={secondaryButtonClass} onClick={() => downloadCsv(`cardano-staking-rewards-all-${currency}.csv`, rewardCsv(entries, currency))}>
                <ArrowDownTrayIcon className="size-4" />
                CSV all years
              </button>
              <button className={secondaryButtonClass} onClick={() => window.print()}>
                <PrinterIcon className="size-4" />
                Print or save as PDF
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {priceError ? <Notice tone="warning">No {currency} values: {priceError}</Notice> : null}
      {loaded && entries.length === 0 ? <div className="surface px-6 py-16 text-center text-sm text-base-content/55">No staking rewards found for these addresses.</div> : null}

      {totals.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 print:hidden">
          {totals.map((total) => (
            <li key={total.year}>
              <button
                className={`surface w-full p-4 text-left transition-colors hover:border-line-strong ${total.year === shownYear ? "border-primary/60" : ""}`}
                onClick={() => setYear(total.year)}
                aria-pressed={total.year === shownYear}
              >
                <p className="section-label">{total.year}</p>
                <p className="text-brand mt-1 text-xl font-semibold tracking-tight">{formatFiat(total.fiat, currency)}</p>
                <p className="text-xs text-base-content/55">
                  {formatAda(total.lovelace)} in {total.rewards} payouts
                </p>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {shownTotal ? (
        <div className="surface flex flex-col gap-4 p-4 sm:p-5">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Staking rewards {shownTotal.year}</h2>
            <p className="mt-1 break-all font-mono text-[11px] text-base-content/55">{loaded?.addresses.map((address) => (reportHandles[address] ? `$${reportHandles[address]} (${address})` : address)).join(", ")}</p>
          </div>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-base-content/45">Value at payout</dt>
              <dd className="text-lg font-semibold tabular-nums">{formatFiat(shownTotal.fiat, currency)}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-base-content/45">Rewards</dt>
              <dd className="text-lg font-semibold tabular-nums">{formatAda(shownTotal.lovelace)}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wide text-base-content/45">Payouts</dt>
              <dd className="text-lg font-semibold tabular-nums">{shownTotal.rewards}</dd>
            </div>
          </dl>
          {coverage ? (
            <div className="flex flex-col gap-2 print:hidden">
              <span className="bar" role="progressbar" aria-label={`Share of ${shownTotal.year} that is covered`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(coverage.share * 100)}>
                <span className="bar-fill" style={{ width: `${coverage.share * 100}%` }} />
              </span>
              <span className="text-xs text-base-content/55 tabular-nums">
                {coverage.passed >= coverage.epochs
                  ? "whole year covered"
                  : `${Math.round(coverage.share * 100)} % of the year covered · ${coverage.epochs - coverage.passed} epoch${coverage.epochs - coverage.passed === 1 ? "" : "s"} to go`}
              </span>
            </div>
          ) : null}
          {shownTotal.unpriced > 0 ? (
            <Notice tone="warning">
              {shownTotal.unpriced} payout{shownTotal.unpriced === 1 ? " has" : "s have"} no {currency} price and {shownTotal.unpriced === 1 ? "is" : "are"} missing from the value.
            </Notice>
          ) : null}
          <div className="flex flex-col gap-2">
            <h3 className="section-label">By month</h3>
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <thead>
                  <tr className="text-xs text-base-content/55">
                    <th>Month</th>
                    {/* the count is the one column a phone can do without, with it the value is cut off */}
                    <th className="hidden text-right sm:table-cell">Payouts</th>
                    <th className="text-right">Rewards</th>
                    <th className="text-right">Value at payout</th>
                  </tr>
                </thead>
                <tbody>
                  {months.map((month) => (
                    <tr key={month.month} className={month.rewards === 0 ? "text-base-content/45" : ""}>
                      <td className="whitespace-nowrap">{formatMonth(month.month)}</td>
                      <td className="hidden text-right tabular-nums sm:table-cell">{month.rewards}</td>
                      <td className="whitespace-nowrap text-right tabular-nums">{formatAda(month.lovelace)}</td>
                      <td className="whitespace-nowrap text-right tabular-nums font-medium">
                        {formatFiat(month.fiat, currency)}
                        {month.unpriced > 0 ? <span className="ml-1 text-xs font-normal text-warning">({month.unpriced} without price)</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <h3 className="section-label">Every payout</h3>
          <div className="overflow-x-auto">
            <table className="table table-sm">
              <thead>
                <tr className="text-xs text-base-content/55">
                  <th>Payout date</th>
                  <th className="text-right">Payout epoch</th>
                  <th className="text-right">Earned in epoch</th>
                  <th className="text-right">Reward</th>
                  <th className="text-right">1 ₳ in {currency}</th>
                  <th className="text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((entry) => (
                  <tr key={`${entry.payoutEpoch}-${entry.operator}`}>
                    <td className="whitespace-nowrap">
                      {formatDay(entry.payoutTime)}
                      {entry.operator ? <span className="ml-2 text-xs text-base-content/55">pool operator reward</span> : null}
                    </td>
                    <td className="text-right tabular-nums">{entry.payoutEpoch}</td>
                    <td className="text-right tabular-nums">{entry.earnedEpoch}</td>
                    <td className="whitespace-nowrap text-right tabular-nums">{formatAda(entry.lovelace)}</td>
                    <td className="text-right tabular-nums text-base-content/65">{entry.price?.toLocaleString(formatLocale(), { minimumFractionDigits: 4, maximumFractionDigits: 4 })}</td>
                    <td className="whitespace-nowrap text-right tabular-nums">{formatFiat(entry.fiat, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <p className="text-xs text-base-content/45">
        A help for your records, not tax advice. How staking rewards are taxed depends on your country and situation, ask a tax adviser. Rewards count on the day they arrive in
        the reward account, two epochs after they were earned, whether or not they are withdrawn. Prices are Kraken closing prices: daily for the last two years, weekly before
        that, so older values are approximate. Deposit refunds and payouts from the treasury are not listed.
      </p>
    </div>
  );
}
