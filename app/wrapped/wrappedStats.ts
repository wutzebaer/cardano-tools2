/**
 * The numbers of a year that make Wrapped more than a statement: rewards per month, the biggest payout,
 * the longest run of rewards, the busiest month and the return on the stake.
 * No wallet, no network: the page and the tests feed it the rows of the account statement.
 */

const LOVELACE = 1_000_000;
/** Epochs per year: an epoch lasts five days. */
const EPOCHS_PER_YEAR = 365 / 5;
/** Below this the balance is too small for the reward to say anything about the return. */
const MIN_BALANCE = 10 * LOVELACE;
/** A few payouts at least, otherwise the return is mostly noise. */
const MIN_REWARD_EPOCHS = 3;
/** Higher returns come from balances that moved, not from the pool: then no return is shown. */
const MAX_RETURN = 15;
/** Below this many transactions a busiest month or a usual hour is chance. */
const MIN_TRANSACTIONS = 5;

export interface StatsRow {
  timestamp: string;
  epoch: number;
  txHash: string;
  /** Lovelace */
  rewards: number;
  /** Lovelace, the change of the balance through this row */
  change: number;
  /** Lovelace, the balance after this row */
  sum: number;
  operations: string[];
}

export interface YearStats {
  /** ADA of rewards per month, January first */
  monthsAda: number[];
  /** Month with the most rewards, 0 = January, null without rewards */
  bestMonth: number | null;
  biggestReward: { ada: number; timestamp: string } | null;
  /** Longest run of epochs in a row that paid a reward */
  longestStreak: number;
  /** Percent per year the rewards brought on the balance, null if it cannot be told */
  ownReturn: number | null;
  busiestMonth: { month: number; transactions: number } | null;
  /** Hour (UTC) most transactions of the year were made in, null for too few */
  usualHour: number | null;
}

export const isReward = (row: StatsRow) => row.operations.some((op) => op.startsWith("REWARD"));
export const isTransaction = (row: StatsRow) => Boolean(row.txHash) && row.operations.some((op) => op === "IN" || op === "OUT");

const mostFrequent = (counts: number[]) => counts.reduce((best, count, index) => (count > counts[best] ? index : best), 0);

/** The numbers of the rows of one year; the rows may come in any order. */
export function yearStats(rows: StatsRow[]): YearStats {
  const rewards = rows.filter(isReward);
  const transactions = rows.filter(isTransaction);

  const monthsAda = Array.from({ length: 12 }, () => 0);
  for (const row of rewards) monthsAda[new Date(row.timestamp).getUTCMonth()] += row.rewards / LOVELACE;
  const bestMonth = rewards.length ? mostFrequent(monthsAda) : null;

  const biggest = rewards.reduce<StatsRow | null>((best, row) => (!best || row.rewards > best.rewards ? row : best), null);

  const epochs = [...new Set(rewards.map((row) => row.epoch))].sort((a, b) => a - b);
  let longestStreak = 0;
  let streak = 0;
  epochs.forEach((epoch, index) => {
    streak = index > 0 && epoch === epochs[index - 1] + 1 ? streak + 1 : 1;
    longestStreak = Math.max(longestStreak, streak);
  });

  // reward against the balance just before it, summed over the epochs from the first to the last payout:
  // an epoch in between without a payout (no block for the pool) counts as zero, then over a year
  const paid = rewards
    .map((row) => ({ epoch: row.epoch, reward: row.rewards, before: row.sum - row.change }))
    .filter(({ reward, before }) => reward > 0 && before >= MIN_BALANCE);
  const span = paid.length ? Math.max(...paid.map((row) => row.epoch)) - Math.min(...paid.map((row) => row.epoch)) + 1 : 0;
  const yearly = paid.length >= MIN_REWARD_EPOCHS ? (paid.reduce((sum, row) => sum + row.reward / row.before, 0) / span) * EPOCHS_PER_YEAR * 100 : null;
  const ownReturn = yearly != null && yearly > 0 && yearly <= MAX_RETURN ? yearly : null;

  const enough = transactions.length >= MIN_TRANSACTIONS;
  const txMonths = Array.from({ length: 12 }, () => 0);
  const txHours = Array.from({ length: 24 }, () => 0);
  for (const row of transactions) {
    const time = new Date(row.timestamp);
    txMonths[time.getUTCMonth()]++;
    txHours[time.getUTCHours()]++;
  }
  const busiest = mostFrequent(txMonths);

  return {
    monthsAda,
    bestMonth,
    biggestReward: biggest ? { ada: biggest.rewards / LOVELACE, timestamp: biggest.timestamp } : null,
    longestStreak,
    ownReturn,
    busiestMonth: enough ? { month: busiest, transactions: txMonths[busiest] } : null,
    usualHour: enough ? mostFrequent(txHours) : null,
  };
}

/** How the return compares with the network, in words for the page. */
export function returnVerdict(ownReturn: number, networkReturn: number) {
  if (ownReturn >= networkReturn * 0.95) return "on par with the network or better";
  if (ownReturn >= networkReturn * 0.8) return "a little below the network";
  return "well below the network";
}
