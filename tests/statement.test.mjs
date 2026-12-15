// The wallet statement and the staking rewards report. Run with `npm test`.
// local times are written for UTC
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";
import { priceAt, statementCsv, statementLines } from "../app/statement/statement.ts";
import { isPaid, rewardCsv, rewardEntries, yearTotals } from "../app/tax/rewardReport.ts";

// ---------------------------------------------------------------------------
// Wallet statement
// ---------------------------------------------------------------------------

test("price lookup takes the latest price at or before the time", () => {
  const prices = [
    [100, 1],
    [200, 2],
    [300, 3],
  ];
  assert.equal(priceAt(prices, 99), undefined);
  assert.equal(priceAt(prices, 100), 1);
  assert.equal(priceAt(prices, 250), 2);
  assert.equal(priceAt(prices, 5000), 3);
  assert.equal(priceAt([], 100), undefined);
});

test("statement has a running balance, fiat values and is newest first", () => {
  const rows = [
    { timestamp: "2024-01-01T00:00:00.000Z", epoch: 458, txHash: "aa", change: 10_000_000, operations: ["IN"], message: "Invoice 12,\nthank you" },
    { timestamp: "2024-01-02T00:00:00.000Z", epoch: 458, txHash: null, change: 500_000, operations: ["REWARD_member"] },
    { timestamp: "2024-01-03T00:00:00.000Z", epoch: 459, txHash: "bb", change: -4_000_000, operations: ["OUT", "IN"] },
  ];
  const prices = [[Date.parse("2024-01-02T00:00:00.000Z") / 1000, 0.5]];
  const lines = statementLines(rows, prices);

  assert.deepEqual(
    lines.map((line) => line.balance),
    [6_500_000, 10_500_000, 10_000_000]
  );
  assert.equal(lines[0].fiat, -2);
  assert.equal(lines[1].fiat, 0.25);
  assert.equal(lines[2].fiat, undefined);

  const csv = statementCsv(lines, "EUR").split("\r\n");
  assert.equal(csv[0], "Timestamp,Epoch,TxHash,Change ADA,Price EUR,Change EUR,Balance ADA,Operations,Message");
  assert.equal(csv[1], "2024-01-03T00:00:00.000Z,459,bb,-4.000000,0.500000,-2.00,6.500000,OUT IN,");
  assert.equal(csv[3], "2024-01-01T00:00:00.000Z,458,aa,10.000000,,,10.000000,IN,\"Invoice 12, thank you\"");
});

// ---------------------------------------------------------------------------
// Staking rewards report
// ---------------------------------------------------------------------------

const EPOCH = 432000;
const epochStart = (epoch) => new Date((1506203091 + epoch * EPOCH) * 1000).toISOString();
const rewardRow = (epoch, rewards, operations = ["REWARD_member"]) => ({ timestamp: epochStart(epoch), epoch, rewards, operations });

test("a reward counts when it is paid out, two epochs after it was earned, at that day's price", () => {
  const payout = Date.parse(epochStart(602)) / 1000;
  const prices = [
    [payout - 86400, 0.4],
    [payout, 0.5],
    [payout + 86400, 0.6],
  ];
  const [entry] = rewardEntries([rewardRow(600, 10_000_000)], (unix) => priceAt(prices, unix), EPOCH);
  assert.equal(entry.earnedEpoch, 600);
  assert.equal(entry.payoutEpoch, 602);
  assert.equal(entry.payoutTime, epochStart(602));
  assert.equal(entry.price, 0.5);
  assert.equal(entry.fiat, 5);
  assert.equal(entry.operator, false);
});

test("only staking rewards are income: refunds, treasury payouts and transactions are left out", () => {
  const rows = [
    rewardRow(600, 10_000_000),
    rewardRow(601, 500_000_000, ["REWARD_refund"]),
    rewardRow(602, 7_000_000, ["REWARD_treasury"]),
    rewardRow(603, 3_000_000, ["REWARD_leader"]),
    { timestamp: epochStart(604), epoch: 604, rewards: 0, operations: ["IN", "OUT"] },
  ];
  const entries = rewardEntries(rows, () => undefined, EPOCH);
  assert.deepEqual(entries.map((entry) => [entry.earnedEpoch, entry.operator]), [[600, false], [603, true]]);
  assert.equal(entries[0].fiat, undefined);
});

test("the year of a reward is the year of its payout, and a year says how many values are missing", () => {
  // epochs 529 and 530 are paid in epochs 531 (30 Dec 2024) and 532 (4 Jan 2025)
  const entries = rewardEntries([rewardRow(529, 10_000_000), rewardRow(530, 20_000_000), rewardRow(531, 30_000_000)], (unix) => (unix < Date.UTC(2025, 0, 6) / 1000 ? 1 : undefined), EPOCH);
  assert.deepEqual(entries.map((entry) => entry.payoutTime.slice(0, 10)), ["2024-12-30", "2025-01-04", "2025-01-09"]);
  assert.deepEqual(yearTotals(entries), [
    { year: 2025, rewards: 2, lovelace: 50_000_000, fiat: 20, unpriced: 1 },
    { year: 2024, rewards: 1, lovelace: 10_000_000, fiat: 10, unpriced: 0 },
  ]);
  assert.equal(isPaid(entries[0], Date.UTC(2024, 11, 29) / 1000), false);
  assert.equal(isPaid(entries[0], Date.UTC(2024, 11, 31) / 1000), true);
});

test("the rewards report exports one line per payout", () => {
  const entries = rewardEntries([rewardRow(529, 12_345_678)], () => 0.9, EPOCH);
  assert.equal(
    rewardCsv(entries, "EUR"),
    "Payout date,Payout epoch,Earned in epoch,Kind,Reward ADA,Price EUR,Value EUR\r\n2024-12-30,531,529,staking reward,12.345678,0.900000,11.11"
  );
});
