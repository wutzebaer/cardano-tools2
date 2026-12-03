// How amounts are written. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ONE_ADA } from "../app/cardano/distribution.ts";
import { formatCompact, formatLovelace, LOVELACE_PER_ADA } from "../app/cardano/format.ts";

test("lovelace is written as ADA as exact as a text asks for", () => {
  assert.equal(formatLovelace(1_234_567_890), "1,234.57 ₳");
  assert.equal(formatLovelace(25_000_000), "25 ₳");
  assert.equal(formatLovelace(25_000_000, { minDigits: 1 }), "25.0 ₳");
  assert.equal(formatLovelace(737_207_901_965, { whole: true }), "737,208 ₳");
  assert.equal(formatLovelace(10_500_000, { maxDigits: 0, unit: "" }), "11");
  // the voting power of a DRep in the picker
  assert.equal(formatLovelace(12_345_678_000_000, { compact: true }), "12.3M ₳");
  assert.equal(formatLovelace(574_185_199_826, { compact: true, unit: "" }), "574.2K");
  assert.equal(formatLovelace(950_000_000, { compact: true }), "950 ₳");
});

test("large counts are cut short", () => {
  assert.deepEqual([999, 1000, 45_000_000_000, 1_250_000].map(formatCompact), ["999", "1K", "45B", "1.3M"]);
});

test("one ADA is a million lovelace, as a number and as a bigint", () => {
  assert.equal(LOVELACE_PER_ADA, 1_000_000);
  assert.equal(ONE_ADA, 1_000_000n);
});
