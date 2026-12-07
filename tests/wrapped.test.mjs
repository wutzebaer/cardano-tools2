// The numbers of Cardano Wrapped. Run with `npm test`.
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";
import { returnVerdict, yearStats } from "../app/wrapped/wrappedStats.ts";
import { factsOf, personaOf } from "../app/wrapped/wrappedFacts.ts";

const ADA = 1_000_000;
const reward = (epoch, timestamp, ada, balanceBefore) => ({ timestamp, epoch, txHash: "", rewards: ada * ADA, change: ada * ADA, sum: (balanceBefore + ada) * ADA, operations: ["REWARD_MEMBER"] });
const tx = (timestamp) => ({ timestamp, epoch: 0, txHash: "ab", rewards: 0, change: -1 * ADA, sum: 100 * ADA, operations: ["IN", "OUT"] });

test("rewards are summed per month and the best month is found", () => {
  const stats = yearStats([reward(600, "2026-01-03T00:00:00Z", 2, 10_000), reward(601, "2026-01-08T00:00:00Z", 3, 10_000), reward(610, "2026-03-01T00:00:00Z", 4, 10_000)]);
  assert.equal(stats.monthsAda[0], 5);
  assert.equal(stats.monthsAda[2], 4);
  assert.equal(stats.bestMonth, 0);
  assert.deepEqual(stats.biggestReward, { ada: 4, timestamp: "2026-03-01T00:00:00Z" });
});

test("the longest run counts epochs in a row, gaps start a new one", () => {
  const rows = [600, 601, 602, 604, 605].map((epoch, i) => reward(epoch, `2026-02-0${i + 1}T00:00:00Z`, 1, 10_000));
  assert.equal(yearStats(rows).longestStreak, 3);
});

test("the return is the reward against the balance before it, over a year", () => {
  // 0.1 % per epoch, 73 epochs a year: 7.3 %
  const rows = [600, 601, 602].map((epoch, i) => reward(epoch, `2026-02-0${i + 1}T00:00:00Z`, 10, 10_000));
  assert.ok(Math.abs(yearStats(rows).ownReturn - 7.3) < 0.01);
});

test("an epoch without a payout between two others counts as zero", () => {
  // three payouts of 0.1 % over four epochs: 0.075 % per epoch, 5.475 % a year
  const rows = [600, 601, 603].map((epoch, i) => reward(epoch, `2026-02-0${i + 1}T00:00:00Z`, 10, 10_000));
  assert.ok(Math.abs(yearStats(rows).ownReturn - 5.475) < 0.01);
});

test("no return for too few payouts, tiny balances or numbers no pool pays", () => {
  assert.equal(yearStats([reward(600, "2026-02-01T00:00:00Z", 10, 10_000)]).ownReturn, null);
  assert.equal(yearStats([600, 601, 602].map((e) => reward(e, "2026-02-01T00:00:00Z", 1, 5))).ownReturn, null);
  assert.equal(yearStats([600, 601, 602].map((e) => reward(e, "2026-02-01T00:00:00Z", 100, 1_000))).ownReturn, null);
});

test("busiest month and usual hour only with enough transactions", () => {
  const few = yearStats([tx("2026-05-01T23:00:00Z")]);
  assert.equal(few.busiestMonth, null);
  assert.equal(few.usualHour, null);
  const many = yearStats(["2026-05-01T23:10:00Z", "2026-05-02T23:20:00Z", "2026-05-03T23:30:00Z", "2026-06-01T08:00:00Z", "2026-07-01T23:00:00Z"].map(tx));
  assert.deepEqual(many.busiestMonth, { month: 4, transactions: 3 });
  assert.equal(many.usualHour, 23);
});

test("a year without anything has no best month and no highlights", () => {
  const stats = yearStats([]);
  assert.equal(stats.bestMonth, null);
  assert.equal(stats.biggestReward, null);
  assert.equal(stats.longestStreak, 0);
  assert.equal(stats.ownReturn, null);
});

test("the verdict compares with the network", () => {
  assert.equal(returnVerdict(2.2, 2.1), "on par with the network or better");
  assert.equal(returnVerdict(1.8, 2.1), "a little below the network");
  assert.equal(returnVerdict(1.2, 2.1), "well below the network");
});

test("weekday, night share, silence, busiest day and holidays", () => {
  // 2026-12-25 is a Friday, 2026-12-26 a Saturday
  const stats = yearStats(["2026-03-01T23:00:00Z", "2026-03-01T23:30:00Z", "2026-03-01T01:00:00Z", "2026-12-25T02:00:00Z", "2026-12-26T03:00:00Z"].map(tx));
  assert.equal(stats.nightShare, 1);
  assert.deepEqual(stats.busiestDay, { date: "2026-03-01", transactions: 3 });
  assert.equal(stats.longestSilence.days, 298);
  assert.deepEqual(stats.specialDays, ["12-25"]);
  assert.equal(stats.favouriteDay.day, 0);
});

const input = (overrides = {}) => ({
  year: 2026, rewardsAda: 100, rewardsUsd: 50, rewardsUsdNow: 80, rewardEpochs: 60, transactions: 0, firstYear: 2022, firstSeen: Date.UTC(2022, 0, 1),
  poolTicker: "TOOLS", vote: "Some DRep", mints: 0, handles: 0, nfts: 0, priceLow: null, priceHigh: null,
  stats: yearStats([600, 601, 602].map((epoch, i) => reward(epoch, `2026-02-0${i + 1}T00:00:00Z`, 10, 10_000))),
  ...overrides,
});

test("a voter is only a Citizen when nothing rarer fits", () => {
  assert.equal(personaOf(input({ transactions: 10, rewardEpochs: 5, firstYear: 2025 })).persona.title, "The Citizen");
  assert.equal(personaOf(input({ firstYear: 2019 })).persona.title, "The Byron Pioneer");
  assert.equal(personaOf(input({ mints: 3 })).persona.title, "The Creator");
  const holiday = personaOf(input({ transactions: 5, stats: yearStats(["2026-12-25T12:00:00Z", "2026-05-02T12:00:00Z", "2026-05-03T12:00:00Z", "2026-06-01T12:00:00Z", "2026-07-01T12:00:00Z"].map(tx)) }));
  assert.equal(holiday.persona.title, "The Christmas Elf");
  assert.ok(holiday.badges.length > 0);
});

test("facts are the most interesting first and say what rewards are worth today", () => {
  const facts = factsOf(input());
  assert.equal(facts[0].label, "Your rewards, then and now");
  assert.equal(facts[0].value, "+60 %");
  assert.ok(facts.length <= 9);
});
