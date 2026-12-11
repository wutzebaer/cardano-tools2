// The treasury page. Run with `npm test`.
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";
import { balanceChart, INITIAL_RESERVES, reservesLeftShare, sharePercent, spendingsByYear, treasuryTotals } from "../app/treasury/treasuryFacts.ts";

const ADA = 1_000_000;
const at = (date) => Date.parse(date) / 1000;
const SPENDINGS = [
  { kind: "vote", epoch: 650, time: at("2026-08-18T21:44:51Z"), amount: 120 * ADA, recipients: 1, title: "A", txHash: "aa", index: 0 },
  { kind: "vote", epoch: 571, time: at("2025-07-19T21:44:51Z"), amount: 80 * ADA, recipients: 2, title: "B", txHash: "bb", index: 0 },
  { kind: "transfer", epoch: 495, time: at("2024-07-05T10:00:00Z"), amount: 100 * ADA, recipients: 1, txHash: "cc" },
  { kind: "transfer", epoch: 374, time: at("2022-11-10T10:00:00Z"), amount: 100 * ADA, recipients: 8421 },
];

test("what is left is measured against everything that ever flowed into the treasury", () => {
  const totals = treasuryTotals(600 * ADA, SPENDINGS);
  assert.equal(totals.voted, 200 * ADA);
  assert.equal(totals.transferred, 200 * ADA);
  assert.equal(totals.spent, 400 * ADA);
  assert.equal(totals.received, 1000 * ADA);
  assert.equal(totals.leftShare, 0.6);
});

test("an untouched treasury is all left, an empty chain does not divide by zero", () => {
  assert.equal(treasuryTotals(500 * ADA, []).leftShare, 1);
  assert.equal(treasuryTotals(0, []).leftShare, 1);
});

test("the reserves are measured against what they began with", () => {
  assert.equal(INITIAL_RESERVES, 13_887_515_255 * ADA);
  assert.equal(sharePercent(reservesLeftShare(5_952_083_199 * ADA)), "42.9");
  assert.equal(reservesLeftShare(INITIAL_RESERVES * 2), 1);
  assert.equal(reservesLeftShare(0), 0);
});

test("a share is not rounded to all or nothing", () => {
  assert.equal(sharePercent(0.566), "56.6");
  assert.equal(sharePercent(1), "100.0");
  assert.equal(sharePercent(0.99999), "99.9");
  assert.equal(sharePercent(0.00001), "0.1");
  assert.equal(sharePercent(0), "0.0");
});

test("spendings are grouped by year, the latest first", () => {
  const years = spendingsByYear([...SPENDINGS].reverse());
  assert.deepEqual(
    years.map((year) => [year.year, year.amount / ADA, year.spendings.length]),
    [
      [2026, 120, 1],
      [2025, 80, 1],
      [2024, 100, 1],
      [2022, 100, 1],
    ]
  );
  const sameYear = spendingsByYear([
    { ...SPENDINGS[1], time: at("2026-01-02T00:00:00Z"), title: "early" },
    SPENDINGS[0],
  ]);
  assert.deepEqual(sameYear[0].spendings.map((spending) => spending.title), ["A", "early"]);
});

test("the balance is drawn from zero to a round figure above the highest balance", () => {
  const history = [
    { epoch: 209, balance: 0 },
    { epoch: 441, balance: 1_500_000_000 * ADA },
    { epoch: 673, balance: 1_444_000_000 * ADA },
  ];
  const chart = balanceChart(history, 100, 40);
  assert.equal(chart.max, 1_500_000_000 * ADA);
  assert.equal(chart.line, "M0.0 40.0L50.0 0.0L100.0 1.5");
  assert.ok(chart.area.endsWith("L100 40L0 40Z"));
  assert.equal(balanceChart([history[0]], 100, 40), null);
});
