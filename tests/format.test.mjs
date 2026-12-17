// How amounts are written. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ONE_ADA } from "../app/cardano/distribution.ts";
import { adaToLovelace, formatCompact, formatLovelace, formatShort, formatUnits, LOVELACE_PER_ADA, parseUnits, unitsText } from "../app/cardano/format.ts";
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

test("an amount of a token is read and written to the last unit", () => {
  assert.equal(parseUnits("37362.44", 6), 37_362_440_000n);
  assert.equal(parseUnits("0.000001", 6), 1n);
  assert.equal(parseUnits(".5", 1), 5n);
  assert.equal(parseUnits("5", 0), 5n);
  assert.equal(parseUnits("1.50", 1), 15n);
  // more than a number can tell apart
  assert.equal(parseUnits("9007199254740993.1", 1), 90_071_992_547_409_931n);
  for (const text of ["", ".", "0", "0.0", "-1", "1e5", "1,5", "abc", "1.2.3"]) assert.equal(parseUnits(text, 6), null, text);
  assert.equal(parseUnits("0.5", 0), null);
  assert.equal(parseUnits("0.0000001", 6), null);
  assert.equal(unitsText(37_362_440_000n, 6), "37362.44");
  assert.equal(unitsText(1n, 6), "0.000001");
  assert.equal(unitsText(5_000_000n, 6), "5");
  assert.equal(unitsText(1200n, 0), "1200");
  assert.equal(formatUnits(37_362_440_001n, 6), "37,362.440001");
  assert.equal(formatUnits(90_071_992_547_409_931n, 1), "9,007,199,254,740,993.1");
  for (const [units, decimals] of [[1n, 0], [123n, 8], [90_071_992_547_409_931n, 3]]) assert.equal(parseUnits(unitsText(units, decimals), decimals), units);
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
