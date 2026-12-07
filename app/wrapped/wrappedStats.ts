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
  /** Weekday (0 = Sunday) with the most transactions and its share, null for too few */
  favouriteDay: { day: number; share: number } | null;
  /** Shares of the transactions on weekends, at night (22–5 UTC) and in the morning (5–10 UTC), null for too few */
  weekendShare: number | null;
  nightShare: number | null;
  morningShare: number | null;
  /** Share of the transactions that fell into the busiest month, null for too few */
  busiestMonthShare: number | null;
  /** Longest stretch without a transaction between two of them, from two weeks on */
  longestSilence: { days: number; from: string; to: string } | null;
  firstMove: string | null;
  lastMove: string | null;
  /** The day (YYYY-MM-DD, UTC) with the most transactions, from three on */
  busiestDay: { date: string; transactions: number } | null;
  withdrawals: number;
  /** Transactions that only brought ADA in, and ones that sent ADA out */
  received: number;
  sent: number;
  /** Special days (MM-DD) with a transaction: see SPECIAL_DAYS */
  specialDays: string[];
  /** Days (YYYY-MM-DD) with a transaction */
  activeDays: string[];
}

/** Days worth a mention when something happened on them, MM-DD */
export const SPECIAL_DAYS: Record<string, { name: string; emoji: string }> = {
  "01-01": { name: "New Year's Day", emoji: "🎆" },
  "02-14": { name: "Valentine's Day", emoji: "💘" },
  "04-01": { name: "April Fools' Day", emoji: "🃏" },
  "07-29": { name: "the Shelley anniversary", emoji: "🐚" },
  "09-29": { name: "Cardano's birthday", emoji: "🎂" },
  "10-31": { name: "Halloween", emoji: "🎃" },
  "12-24": { name: "Christmas Eve", emoji: "🎄" },
  "12-25": { name: "Christmas Day", emoji: "🎁" },
  "12-31": { name: "New Year's Eve", emoji: "🥂" },
};

const DAY = 24 * 60 * 60 * 1000;
const dateOf = (timestamp: string) => timestamp.slice(0, 10);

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

  const txDays = Array.from({ length: 7 }, () => 0);
  let weekend = 0;
  let night = 0;
  let morning = 0;
  const perDate = new Map<string, number>();
  for (const row of transactions) {
    const time = new Date(row.timestamp);
    const day = time.getUTCDay();
    const hour = time.getUTCHours();
    txDays[day]++;
    if (day === 0 || day === 6) weekend++;
    if (hour >= 22 || hour < 5) night++;
    else if (hour < 10) morning++;
    const date = dateOf(time.toISOString());
    perDate.set(date, (perDate.get(date) ?? 0) + 1);
  }
  const favourite = mostFrequent(txDays);
  const share = (count: number) => (enough ? count / transactions.length : null);

  const times = transactions.map((row) => Date.parse(row.timestamp)).sort((a, b) => a - b);
  let silence: { days: number; from: string; to: string } | null = null;
  for (let i = 1; i < times.length; i++) {
    const days = Math.floor((times[i] - times[i - 1]) / DAY);
    if (days >= 14 && (!silence || days > silence.days)) silence = { days, from: new Date(times[i - 1]).toISOString(), to: new Date(times[i]).toISOString() };
  }
  const [busiestDate, busiestDayCount] = [...perDate.entries()].reduce<[string, number]>((best, entry) => (entry[1] > best[1] ? entry : best), ["", 0]);
  const activeDays = [...perDate.keys()].sort();

  return {
    monthsAda,
    bestMonth,
    biggestReward: biggest ? { ada: biggest.rewards / LOVELACE, timestamp: biggest.timestamp } : null,
    longestStreak,
    ownReturn,
    busiestMonth: enough ? { month: busiest, transactions: txMonths[busiest] } : null,
    usualHour: enough ? mostFrequent(txHours) : null,
    favouriteDay: enough ? { day: favourite, share: txDays[favourite] / transactions.length } : null,
    weekendShare: share(weekend),
    nightShare: share(night),
    morningShare: share(morning),
    busiestMonthShare: share(txMonths[busiest]),
    longestSilence: silence,
    firstMove: times.length ? new Date(times[0]).toISOString() : null,
    lastMove: times.length ? new Date(times[times.length - 1]).toISOString() : null,
    busiestDay: busiestDayCount >= 3 ? { date: busiestDate, transactions: busiestDayCount } : null,
    withdrawals: rows.filter((row) => row.operations.includes("WITHDRAW")).length,
    received: transactions.filter((row) => row.operations.includes("IN") && !row.operations.includes("OUT")).length,
    sent: transactions.filter((row) => row.operations.includes("OUT")).length,
    specialDays: [...new Set(activeDays.map((date) => date.slice(5)))].filter((day) => day in SPECIAL_DAYS),
    activeDays,
  };
}

/** How the return compares with the network, in words for the page. */
export function returnVerdict(ownReturn: number, networkReturn: number) {
  if (ownReturn >= networkReturn * 0.95) return "on par with the network or better";
  if (ownReturn >= networkReturn * 0.8) return "a little below the network";
  return "well below the network";
}
