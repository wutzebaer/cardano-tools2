// How the message of a transaction is split into CIP-20 lines. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { MESSAGE_LINE_BYTES, messageLines } from "../app/cardano/txMessage.ts";

const bytes = (text) => new TextEncoder().encode(text).length;

test("a short message stays one line", () => {
  assert.deepEqual(messageLines("  Thank you for staking  "), ["Thank you for staking"]);
});

test("a long message is split between words, no line longer than 64 bytes", () => {
  const message = "Your stake pool MANT retired: you earn no rewards now. Restake, e.g. with the small pool TOOLS or find one on cardano-tools.io";
  const lines = messageLines(message);
  assert.ok(lines.length > 1);
  for (const line of lines) assert.ok(bytes(line) <= MESSAGE_LINE_BYTES, line);
  assert.equal(lines.join(" "), message);
});

test("typed line breaks start a new line, empty ones are left out", () => {
  assert.deepEqual(messageLines("first\n\nsecond"), ["first", "second"]);
});

test("a word longer than a line is cut without splitting a character", () => {
  const word = "ä".repeat(40);
  const lines = messageLines(word);
  assert.deepEqual(lines, ["ä".repeat(32), "ä".repeat(8)]);
});

test("an empty message has no lines", () => {
  assert.deepEqual(messageLines("   "), []);
});
