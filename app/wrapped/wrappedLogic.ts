import { getAddressTokens, getMints, getStakeHandleList, getStatement } from "@cardano/dbsync";
import { shortenId } from "@cardano/format";
import { cache } from "react";
import { load as loadCheck } from "../check/summary";
import { loadPrices, PricePoint } from "../statement/loadStatement";
import { Fact, factsOf, FactInput, Persona, personaOf } from "./wrappedFacts";
import { isReward, isTransaction, YearStats, yearStats } from "./wrappedStats";

export type { Fact, Persona };

const LOVELACE = 1_000_000;
/** Unix ms of a mainnet slot: Shelley began at slot 4492800 on 2020-07-29 21:44:51 UTC, one slot a second */
/** Policy of the ADA Handles: they are counted as handles, not as NFTs */
const HANDLE_POLICY = "f0ff48bbb7bbe9d59a40f1ce90e9e9d0ff5002ec48f232b49ca0fb9a";
const slotTime = (slot: number) => (1596059091 + (slot - 4492800)) * 1000;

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
  /** More titles that also fit, short */
  badges: string[];
  /** Fun facts, the most interesting first */
  facts: Fact[];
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

  const priced = prices.ok ? prices.value : [];
  const inYearPrices = priced.filter(([seconds]) => seconds * 1000 >= start && seconds * 1000 < end);
  const extreme = (pick: (a: number, b: number) => boolean) => {
    const found = inYearPrices.reduce<[number, number] | null>((best, point) => (!best || pick(point[1], best[1]) ? point : best), null);
    return found ? { date: new Date(found[0] * 1000).toISOString().slice(0, 10), price: found[1] } : null;
  };
  const today = priced.length ? priced[priced.length - 1][1] : null;
  const rewardsAda = rewards.reduce((sum, row) => sum + row.rewards, 0) / LOVELACE;

  // a few things around the address; each may fail without taking the page down
  const [mints, handles, tokens] = await Promise.all([
    getMints(stakeAddress).catch(() => null),
    getStakeHandleList(stakeAddress).catch(() => null),
    getAddressTokens(stakeAddress).catch(() => null),
  ]);
  const mintsInYear = mints
    ? new Set(mints.filter((mint) => { const time = slotTime(mint.slotNo); return time >= start && time < end; }).map((mint) => mint.fingerprint)).size
    : null;

  const base = {
    year,
    name: check.label.startsWith("$") ? check.label : shortenId(stakeAddress, 8),
    stakeAddress,
    rewardsAda,
    rewardsUsd,
    rewardEpochs: rewards.length,
    transactions: transactions.length,
    firstYear: sorted[0] ? new Date(sorted[0].timestamp).getUTCFullYear() : null,
    poolTicker: check.check.pool?.ticker ?? (check.check.pool ? "a pool without a name" : null),
    vote: voteOf(check.check.drepId, check.drepName),
  };
  const stats = yearStats(inYear);
  const factInput: FactInput = {
    ...base,
    rewardsUsdNow: today != null && prices.ok ? rewardsAda * today : null,
    firstSeen: sorted[0] ? Date.parse(sorted[0].timestamp) : null,
    mints: mintsInYear,
    handles: handles ? handles.length : null,
    nfts: tokens ? tokens.filter((token) => token.quantity === 1 && token.maPolicyId !== HANDLE_POLICY).length : null,
    priceLow: extreme((a, b) => a < b),
    priceHigh: extreme((a, b) => a > b),
    stats,
  };
  const { persona, badges } = personaOf(factInput);
  const networkReturn = check.performance?.networkRoa;
  return { ...base, persona, badges, facts: factsOf(factInput), stats, networkReturn: networkReturn && networkReturn > 0 ? networkReturn : null };
});

/** The year that is shown: the running one, and in the first half of January still the one that just ended. */
export function wrappedYear(now = new Date()) {
  return now.getUTCMonth() === 0 && now.getUTCDate() <= 15 ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
}
