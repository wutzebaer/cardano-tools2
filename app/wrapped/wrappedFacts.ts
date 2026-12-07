/**
 * The title and the fun facts of a year. Pure, so the page, the preview image and the tests share it.
 * Every rule looks for what sets this address apart; the rarer it is, the higher it ranks, so two addresses
 * rarely get the same page. Never about how much someone holds.
 */
import { SPECIAL_DAYS, type YearStats } from "./wrappedStats.ts";

export interface Persona {
  title: string;
  text: string;
}

/** What the facts are made from: the numbers of the year and a few things around the address */
export interface FactInput {
  year: number;
  rewardsAda: number;
  rewardsUsd: number | null;
  /** Value of this year's rewards at today's price */
  rewardsUsdNow: number | null;
  rewardEpochs: number;
  transactions: number;
  firstYear: number | null;
  /** Unix ms of the first transaction or reward ever */
  firstSeen: number | null;
  poolTicker: string | null;
  vote: string | null;
  /** Tokens minted by the address this year, null if unknown */
  mints: number | null;
  /** ADA Handles of the address, null if unknown */
  handles: number | null;
  /** NFTs (quantity one) the address holds now, null if unknown */
  nfts: number | null;
  /** Cheapest and dearest day of ADA this year, in USD */
  priceLow: { date: string; price: number } | null;
  priceHigh: { date: string; price: number } | null;
  stats: YearStats;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** One coffee, in USD */
const COFFEE = 4;
const DAY = 24 * 60 * 60 * 1000;

const count = (value: number) => Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
const ada = (value: number) => `${Intl.NumberFormat("en-US", { maximumFractionDigits: value < 10 ? 1 : 0 }).format(value)} ₳`;
const percent = (share: number) => `${Math.round(share * 100)} %`;
export const dayText = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
const hourText = (hour: number) => `${String(hour).padStart(2, "0")}:00 UTC`;

interface Candidate extends Persona {
  /** Higher is rarer and wins */
  score: number;
  /** Short name for the badges under the title */
  badge: string;
}

function candidates(w: FactInput): Candidate[] {
  const s = w.stats;
  const list: Candidate[] = [];
  const add = (score: number, title: string, text: string, badge = title.replace(/^The /, "")) => list.push({ score, title, text, badge });

  if (w.transactions >= 1000) add(97, "The Machine", `${count(w.transactions)} transactions in one year. Are you sure you are human?`);
  if (w.firstYear != null && w.firstYear <= 2019) add(92, "The Byron Pioneer", `On chain since ${w.firstYear}, before staking even existed. You were here first.`, "Byron Pioneer");
  if (w.mints && w.mints >= 10) add(90, "The Token Factory", `${count(w.mints)} tokens minted this year. Somebody has to make them.`);
  else if (w.mints) add(84, "The Creator", `You minted ${w.mints === 1 ? "a token" : `${w.mints} tokens`} this year. Cardano has a little more of you in it now.`);
  if (w.handles != null && w.handles >= 10) add(58, "The Handle Hoarder", `${count(w.handles)} ADA Handles. Every name deserves a home.`);
  if (w.firstYear === 2020) add(80, "The OG", "On chain since 2020, the year staking began. You saw Shelley go live.");
  if (s.specialDays.includes("12-25")) add(78, "The Christmas Elf", "A transaction on Christmas Day. Even Santa uses Cardano.");
  if (s.longestSilence && s.longestSilence.days >= 180) add(76, "The Comeback", `${s.longestSilence.days} days of silence, then back on chain. Welcome back.`);
  if (w.nfts != null && w.nfts >= 100) add(74, "The Collector", `${count(w.nfts)} NFTs in the wallet. A small museum on chain.`);
  if (w.firstYear === w.year) add(72, "The Newcomer", "Your first year on Cardano. Welcome on board.");
  if (s.nightShare != null && s.nightShare >= 0.5) add(70, "The Night Owl", `${percent(s.nightShare)} of your transactions went out between 22:00 and 05:00 UTC. Sleep is for the bears.`);
  if (s.morningShare != null && s.morningShare >= 0.5) add(70, "The Early Bird", `${percent(s.morningShare)} of your transactions went out before 10:00 UTC. The early bird gets the block.`);
  if (s.busiestMonthShare != null && s.busiestMonthShare >= 0.6 && w.transactions >= 10 && s.busiestMonth)
    add(68, "The Sprinter", `${percent(s.busiestMonthShare)} of the year's transactions in ${MONTH_NAMES[s.busiestMonth.month]} alone. All in, then calm again.`);
  if (s.weekendShare != null && s.weekendShare >= 0.6) add(66, "The Weekend Warrior", `${percent(s.weekendShare)} of your transactions happened on Saturdays and Sundays.`);
  if (w.transactions >= 100) add(64, "The Power User", `${count(w.transactions)} transactions in one year. The chain knows your name.`);
  const holidayTitles: Record<string, [string, string]> = {
    "01-01": ["The Firework", "On chain on New Year's Day. Starting the year the right way."],
    "02-14": ["The Romantic", "A transaction on Valentine's Day. Some love ADA most."],
    "04-01": ["The Joker", "A transaction on April Fools' Day. No joke."],
    "07-29": ["The Shelley Fan", "On chain on the anniversary of Shelley, the day staking began."],
    "09-29": ["The Birthday Guest", "On chain on Cardano's birthday. Happy birthday, Cardano!"],
    "10-31": ["The Pumpkin", "A transaction on Halloween. Trick or treat?"],
    "12-24": ["The Christmas Eve Elf", "Busy on Christmas Eve. The presents can wait."],
    "12-31": ["The Last Minute", "A transaction on New Year's Eve. Just in time."],
  };
  const holiday = s.specialDays.find((day) => day in holidayTitles);
  if (holiday && !s.specialDays.includes("12-25")) add(62, holidayTitles[holiday][0], holidayTitles[holiday][1]);
  if (s.specialDays.length >= 2) add(77, "The Party Animal", `On chain on ${s.specialDays.length} holidays this year. Cardano is part of every celebration.`);
  if (w.transactions === 0 && w.rewardEpochs > 0) add(60, "The Diamond Hand", "Not a single transaction all year. Just staking and letting the rewards pile up.");
  if (w.transactions > 0 && w.transactions <= 3) add(56, "The Minimalist", `Only ${w.transactions === 1 ? "one transaction" : `${w.transactions} transactions`} all year. Every move counted.`);
  if (s.longestStreak >= 60) add(54, "The Loyalist", `Rewards in ${s.longestStreak} epochs in a row. Not one missed.`);
  if (s.withdrawals === 0 && w.rewardEpochs >= 20) add(50, "The Compounder", "Not one withdrawal: every reward stayed staked and earned more rewards.");
  if (w.firstYear != null && w.year - w.firstYear >= 4) add(46, "The Veteran", `On chain since ${w.firstYear}. You have seen a few cycles.`);
  if (w.rewardEpochs === 0) add(30, "The Free Spirit", "No staking this year. Delegating is free and your ADA never leaves your wallet.");
  if (w.vote && w.vote !== "abstain" && w.vote !== "no confidence" && w.rewardEpochs > 0) add(20, "The Citizen", "Staking and a say in governance. This is how Cardano is meant to be used.");
  add(0, "The Steady Staker", "Staked, collected, carried on. Quietly doing it right.");
  return list.sort((a, b) => b.score - a.score);
}

/** The title of the year and up to three more that also fit, as badges */
export function personaOf(w: FactInput): { persona: Persona; badges: string[] } {
  const [first, ...rest] = candidates(w);
  return { persona: { title: first.title, text: first.text }, badges: rest.filter((c) => c.score > 0).slice(0, 3).map((c) => c.badge) };
}

export interface Fact {
  emoji: string;
  label: string;
  value: string;
  detail?: string;
  /** Higher is more interesting and comes first */
  weight: number;
}

const MAX_FACTS = 9;

/** The fun facts that apply to this year, the most interesting first */
export function factsOf(w: FactInput): Fact[] {
  const s = w.stats;
  const facts: Fact[] = [];
  const add = (weight: number, emoji: string, label: string, value: string, detail?: string) => facts.push({ weight, emoji, label, value, detail });

  if (w.rewardsUsd && w.rewardsUsdNow && w.rewardsUsd >= 1) {
    const change = w.rewardsUsdNow / w.rewardsUsd - 1;
    add(Math.abs(change) >= 0.2 ? 90 : 60, change >= 0 ? "📈" : "📉", "Your rewards, then and now", `${change >= 0 ? "+" : ""}${Math.round(change * 100)} %`, `$${count(w.rewardsUsd)} on the days they were paid, $${count(w.rewardsUsdNow)} at today's price`);
  }
  if (w.rewardsUsd && w.rewardsUsd >= COFFEE * 2) add(70, "☕", "Coffee on the house", `${count(w.rewardsUsd / COFFEE)} coffees`, "that's what the rewards paid for, at $4 a cup");
  if (w.rewardsAda > 0) {
    const yearStart = Date.UTC(w.year, 0, 1);
    const days = Math.max(1, Math.min(365, Math.ceil((Math.min(Date.now(), Date.UTC(w.year + 1, 0, 1)) - yearStart) / DAY)));
    add(55, "😴", "Earned while you slept", `${ada(w.rewardsAda / days)} a day`, "on average, without lifting a finger");
  }
  if (s.biggestReward) add(50, "🏆", "Biggest single reward", ada(s.biggestReward.ada), dayText(s.biggestReward.timestamp));
  if (s.longestStreak > 1) add(s.longestStreak >= 60 ? 65 : 45, "🔥", "Longest run of rewards", `${s.longestStreak} epochs`, `${s.longestStreak * 5} days without a gap`);
  if (w.rewardEpochs >= 10) add(s.withdrawals === 0 ? 58 : 40, s.withdrawals === 0 ? "🧊" : "💸", "Withdrawals", s.withdrawals === 0 ? "never" : `${s.withdrawals}×`, s.withdrawals === 0 ? "every reward kept on staking" : "rewards moved to the wallet");

  for (const day of s.specialDays) {
    const special = SPECIAL_DAYS[day];
    add(day === "09-29" ? 88 : 80, special.emoji, "Holiday on chain", special.name, "you made a transaction that day");
  }
  if (w.priceLow && s.activeDays.includes(w.priceLow.date)) add(86, "🛒", "Active on the cheapest day", dayText(w.priceLow.date), `ADA was at $${w.priceLow.price.toFixed(2)}, the year's low`);
  if (w.priceHigh && s.activeDays.includes(w.priceHigh.date)) add(84, "🚀", "Active on the priciest day", dayText(w.priceHigh.date), `ADA was at $${w.priceHigh.price.toFixed(2)}, the year's high`);
  if (s.busiestDay) add(s.busiestDay.transactions >= 10 ? 75 : 52, "⚡", "Busiest day", dayText(s.busiestDay.date), `${s.busiestDay.transactions} transactions in one day`);
  if (s.longestSilence) add(s.longestSilence.days >= 90 ? 72 : 48, "🤫", "Longest silence", `${s.longestSilence.days} days`, `${dayText(s.longestSilence.from)} to ${dayText(s.longestSilence.to)}`);
  if (s.favouriteDay && s.favouriteDay.share >= 0.25) add(54, "📅", "Your day of the week", WEEKDAYS[s.favouriteDay.day], `${percent(s.favouriteDay.share)} of your transactions`);
  if (s.usualHour != null)
    add(46, s.usualHour >= 22 || s.usualHour < 5 ? "🦉" : s.usualHour < 10 ? "🐦" : "🕒", s.usualHour >= 22 || s.usualHour < 5 ? "Night owl" : s.usualHour < 10 ? "Early bird" : "Usual time", hourText(s.usualHour), "when most of your transactions went out");
  if (s.busiestMonth) add(42, "🗓️", "Busiest month", MONTH_NAMES[s.busiestMonth.month], `${s.busiestMonth.transactions} transactions`);
  if (s.firstMove && w.transactions >= 2) add(36, "🎬", "First move of the year", dayText(s.firstMove), s.lastMove ? `and the last one on ${dayText(s.lastMove)}` : undefined);
  if (w.transactions >= 5 && (s.received > s.sent * 2 || s.sent > s.received * 2))
    add(44, s.received > s.sent ? "📥" : "📤", s.received > s.sent ? "More in than out" : "More out than in", `${s.received} in, ${s.sent} out`, s.received > s.sent ? "you received far more often than you sent" : "you sent far more often than you received");
  if (w.mints) add(82, "🪄", "Tokens minted", count(w.mints), "this year, by this address");
  if (w.handles && w.handles >= 2) add(w.handles >= 10 ? 70 : 40, "🏷️", "ADA Handles", count(w.handles), w.handles === 1 ? "a name on chain" : "names on chain");
  if (w.nfts && w.nfts >= 10) add(w.nfts >= 100 ? 74 : 50, "🖼️", "NFTs in the wallet", count(w.nfts), "held right now");
  if (w.firstSeen) {
    const days = Math.floor((Date.now() - w.firstSeen) / DAY);
    if (days >= 365) add(38, "⏳", "Days on Cardano", count(days), `since ${new Date(w.firstSeen).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}`);
  }
  return facts.sort((a, b) => b.weight - a.weight).slice(0, MAX_FACTS);
}
