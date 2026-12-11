/** What the treasury of Cardano holds and what was paid out of it, put into the figures the page shows. */

export interface TreasurySpending {
  /** "vote": a withdrawal that was voted on. "transfer": moved by the founding entities before governance was on chain */
  kind: string;
  epoch: number;
  /** Seconds */
  time: number;
  /** Lovelace */
  amount: number;
  recipients: number;
  title?: string;
  txHash?: string;
  index?: number;
}

export interface TreasuryEpoch {
  epoch: number;
  /** Lovelace */
  balance: number;
}

/**
 * Lovelace the reserves of mainnet began with: the 45 billion ADA there will ever be, less the 31,112,484,745 ADA
 * handed out when the chain started. Nothing is ever added to the reserves.
 */
export const INITIAL_RESERVES = (45_000_000_000 - 31_112_484_745) * 1_000_000;

/** Share of the reserves that has not been handed out yet, 0 to 1. */
export const reservesLeftShare = (reserves: number) => Math.min(Math.max(reserves / INITIAL_RESERVES, 0), 1);

export interface TreasuryTotals {
  /** Lovelace paid out since the beginning */
  spent: number;
  /** Lovelace paid out by withdrawals that were voted on */
  voted: number;
  /** Lovelace moved by the founding entities */
  transferred: number;
  /** Lovelace that ever flowed into the treasury: what is in it and what was paid out */
  received: number;
  /** Share of everything received that is still in the treasury, 0 to 1 */
  leftShare: number;
}

export function treasuryTotals(balance: number, spendings: TreasurySpending[]): TreasuryTotals {
  const sum = (kind: string) => spendings.filter((spending) => spending.kind === kind).reduce((total, spending) => total + spending.amount, 0);
  const voted = sum("vote");
  const transferred = sum("transfer");
  const spent = voted + transferred;
  const received = balance + spent;
  return { spent, voted, transferred, received, leftShare: received > 0 ? balance / received : 1 };
}

/** A share as the page writes it: 56.6 %, never 100 % while something is gone and never 0 % while something is left. */
export function sharePercent(share: number) {
  const tenths = Math.round(share * 1000) / 10;
  if (share < 1 && tenths >= 100) return "99.9";
  if (share > 0 && tenths <= 0) return "0.1";
  return tenths.toFixed(1);
}

export interface SpendingYear {
  year: number;
  /** Lovelace */
  amount: number;
  spendings: TreasurySpending[];
}

/** The spendings by the year they left the treasury in (UTC), the latest year first and in it the latest spending first. */
export function spendingsByYear(spendings: TreasurySpending[]): SpendingYear[] {
  const years = new Map<number, SpendingYear>();
  for (const spending of [...spendings].sort((a, b) => b.time - a.time || b.amount - a.amount)) {
    const year = new Date(spending.time * 1000).getUTCFullYear();
    const entry = years.get(year) ?? { year, amount: 0, spendings: [] };
    entry.amount += spending.amount;
    entry.spendings.push(spending);
    years.set(year, entry);
  }
  return [...years.values()].sort((a, b) => b.year - a.year);
}

export interface BalanceChart {
  /** Path of the line in a box of width x height, the oldest epoch on the left */
  line: string;
  /** The same line closed down to the bottom, to be filled */
  area: string;
  /** Lovelace the top of the box stands for */
  max: number;
}

/** The balance per epoch as a line in a box, from zero at the bottom to a round figure above the highest balance at the top. */
export function balanceChart(history: TreasuryEpoch[], width: number, height: number): BalanceChart | null {
  if (history.length < 2) return null;
  const highest = Math.max(...history.map((entry) => entry.balance));
  if (highest <= 0) return null;
  // a round top: the next quarter of a billion ADA
  const step = 250_000_000 * 1_000_000;
  const max = Math.ceil(highest / step) * step;
  const first = history[0].epoch;
  const span = history[history.length - 1].epoch - first;
  const points = history.map((entry) => {
    const x = ((entry.epoch - first) / span) * width;
    const y = height - (Math.max(entry.balance, 0) / max) * height;
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  });
  const line = `M${points.join("L")}`;
  return { line, area: `${line}L${width} ${height}L0 ${height}Z`, max };
}
