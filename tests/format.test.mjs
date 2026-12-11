// How amounts are written. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ONE_ADA } from "../app/cardano/distribution.ts";
import { adaToLovelace, formatCompact, formatLovelace, formatShort, LOVELACE_PER_ADA } from "../app/cardano/format.ts";
import { csvAda, csvText } from "../app/statement/csv.ts";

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

test("large amounts are written short with two decimals", () => {
  assert.deepEqual(
    [0, 999, 1532, 540_750, 999_999, 120_000_000, 1_444_573_004, 45_000_000_000_000, -2_500_000].map(formatShort),
    ["0", "999", "1.53K", "540.75K", "1.00M", "120.00M", "1.44B", "45.00T", "-2.50M"]
  );
});

test("an amount typed into a field becomes lovelace, anything else nothing", () => {
  assert.equal(adaToLovelace("1.5"), 1_500_000n);
  assert.equal(adaToLovelace(" 1000 "), 1_000_000_000n);
  assert.equal(adaToLovelace("0.0000004"), 0n);
  assert.deepEqual(["", " ", "abc", "-1", "0", "1,5"].map(adaToLovelace), [0n, 0n, 0n, 0n, 0n, 0n]);
});

test("CSV quotes what would break a line apart", () => {
  assert.equal(csvText([["a", "b"], ["x,y", 'say "hi"', null, undefined, 3, "semi;colon", "two\nlines"]]), 'a,b\r\n"x,y","say ""hi""",,,3,"semi;colon","two\nlines"');
  assert.deepEqual([csvAda(12_345_678), csvAda(-4_000_000), csvAda(0)], ["12.345678", "-4.000000", "0.000000"]);
});

test("one ADA is a million lovelace, as a number and as a bigint", () => {
  assert.equal(LOVELACE_PER_ADA, 1_000_000);
  assert.equal(ONE_ADA, 1_000_000n);
});
