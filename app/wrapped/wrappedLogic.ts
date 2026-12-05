import { getStatement } from "@cardano/dbsync";
import { shortenId } from "@cardano/format";
import { cache } from "react";
import { load as loadCheck } from "../check/summary";
import { loadPrices, PricePoint } from "../statement/loadStatement";
import { isReward, isTransaction, YearStats, yearStats } from "./wrappedStats";

const LOVELACE = 1_000_000;

export interface Persona {
  title: string;
  text: string;
}

export interface Wrapped {
  year: number;
  /** `$handle` or shortened stake address, for headings and the preview image */
  name: string;
  stakeAddress: string;
  rewardsAda: number;
  /** Value of the rewards on the day each was paid, null if prices were not available */
  rewardsUsd: number | null;
  rewardEpochs: number;
  transactions: number;
  /** Year of the first transaction or reward of the address */
  firstYear: number | null;
  poolTicker: string | null;
  /** "DRep name", "abstain", "no confidence" or null when the choice is still open */
  vote: string | null;
  persona: Persona;
  stats: YearStats;
  /** Percent per year delegators earned across the network lately, null if unknown */
  networkReturn: number | null;
}

/** Price of one ADA at the given time: the last close at or before it. Prices are ascending. */
function priceAt(prices: PricePoint[], unixSeconds: number) {
  let low = 0;
  let high = prices.length - 1;
  if (high < 0 || prices[0][0] > unixSeconds) return null;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (prices[middle][0] <= unixSeconds) low = middle;
    else high = middle - 1;
  }
  return prices[low][1];
}

type Base = Omit<Wrapped, "persona" | "stats" | "networkReturn">;

/** One title per address, the first rule that fits. Light-hearted, never about how much someone holds. */
function personaOf(w: Base): Persona {
  if (w.transactions === 0 && w.rewardEpochs > 0) return { title: "The Diamond Hand", text: "Not a single transaction all year. Just staking and letting the rewards pile up." };
  if (w.transactions >= 100) return { title: "The Power User", text: `${w.transactions} transactions in one year. The chain knows your name.` };
  if (w.vote && w.vote !== "abstain" && w.rewardEpochs > 0) return { title: "The Citizen", text: "Staking and a say in governance. This is how Cardano is meant to be used." };
  if (w.firstYear === w.year) return { title: "The Newcomer", text: "Your first year on Cardano. Welcome on board." };
  if (w.firstYear != null && w.year - w.firstYear >= 4) return { title: "The Veteran", text: `On chain since ${w.firstYear}. You have seen a few cycles.` };
  if (w.rewardEpochs === 0) return { title: "The Free Spirit", text: "No staking this year. Delegating is free and your ADA never leaves your wallet." };
  return { title: "The Steady Staker", text: "Staked, collected, carried on. Quietly doing it right." };
}

function voteOf(drepId: string | undefined, drepName: string | null) {
  if (!drepId) return null;
  if (drepId === "drep_always_abstain") return "abstain";
  if (drepId === "drep_always_no_confidence") return "no confidence";
  return drepName ?? shortenId(drepId, 8);
}

/** The year of an address in numbers, without balances: the page is made to be shared. The page, its metadata and its preview image share one request. */
export const loadWrapped = cache(async (input: string, year: number): Promise<Wrapped | { error: string }> => {
  const check = await loadCheck(input);
  if ("error" in check) return { error: check.error };
  const { stakeAddress } = check;

  const [rows, prices] = await Promise.all([getStatement(stakeAddress).catch(() => null), loadPrices("USD")]);
  if (!rows) return { error: "The history of this address could not be loaded. Please try again in a moment." };
  const sorted = [...rows].sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));

  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  const inYear = sorted.filter((row) => {
    const time = Date.parse(row.timestamp);
    return time >= start && time < end;
  });

  const rewards = inYear.filter(isReward);
  const transactions = inYear.filter(isTransaction);
  const rewardsUsd = prices.ok
    ? rewards.reduce((sum, row) => sum + (row.rewards / LOVELACE) * (priceAt(prices.value, Date.parse(row.timestamp) / 1000) ?? 0), 0)
    : null;

  const base: Base = {
    year,
    name: check.label.startsWith("$") ? check.label : shortenId(stakeAddress, 8),
    stakeAddress,
    rewardsAda: rewards.reduce((sum, row) => sum + row.rewards, 0) / LOVELACE,
    rewardsUsd,
    rewardEpochs: rewards.length,
    transactions: transactions.length,
    firstYear: sorted[0] ? new Date(sorted[0].timestamp).getUTCFullYear() : null,
    poolTicker: check.check.pool?.ticker ?? (check.check.pool ? "a pool without a name" : null),
    vote: voteOf(check.check.drepId, check.drepName),
  };
  const networkReturn = check.performance?.networkRoa;
  return { ...base, persona: personaOf(base), stats: yearStats(inYear), networkReturn: networkReturn && networkReturn > 0 ? networkReturn : null };
});

/** The year that is shown: the running one, and in the first half of January still the one that just ended. */
export function wrappedYear(now = new Date()) {
  return now.getUTCMonth() === 0 && now.getUTCDate() <= 15 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
}
