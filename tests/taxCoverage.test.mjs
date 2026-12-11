// The year bar of the rewards report. Run with `npm test`.
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";
import { yearCoverage } from "../app/tax/rewardReport.ts";

const ANCHOR = 1506203091; // start of epoch 0 on mainnet
const EPOCH = 432000;
const unix = (iso) => Date.parse(iso) / 1000;

test("a year has 73 epoch starts", () => {
  assert.equal(yearCoverage(2025, unix("2030-01-01T00:00:00Z"), ANCHOR, EPOCH).epochs, 73);
});

test("a year that is over is covered as a whole", () => {
  const coverage = yearCoverage(2025, unix("2026-12-11T12:00:00Z"), ANCHOR, EPOCH);
  assert.equal(coverage.passed, coverage.epochs);
  assert.equal(coverage.share, 1);
});

test("a year that has not begun is not covered", () => {
  assert.deepEqual(yearCoverage(2027, unix("2026-12-11T12:00:00Z"), ANCHOR, EPOCH).passed, 0);
});

test("the running year counts the epoch starts that have passed", () => {
  // epoch 673 began on 2026-12-10T21:44:51Z; four more begin before the year ends (15, 20, 25 and 30 December)
  const coverage = yearCoverage(2026, unix("2026-12-11T12:00:00Z"), ANCHOR, EPOCH);
  assert.equal(coverage.epochs - coverage.passed, 4);
  const before = yearCoverage(2026, unix("2026-12-10T21:00:00Z"), ANCHOR, EPOCH);
  assert.equal(before.epochs - before.passed, 5);
});
