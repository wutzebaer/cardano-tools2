// DexHunter's verification form. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { xUsername } from "../app/cardano/dexhunter.ts";

test("the X username comes from a profile link or a name", () => {
  assert.equal(xUsername("https://x.com/wutzebaer1"), "wutzebaer1");
  assert.equal(xUsername("https://twitter.com/@cardano_tools/status/1?s=20"), "cardano_tools");
  assert.equal(xUsername("@wutzebaer1"), "wutzebaer1");
});

test("anything else gives no username", () => {
  assert.equal(xUsername("https://cardano-tools.io"), "");
  assert.equal(xUsername(undefined), "");
  assert.equal(xUsername("a name with spaces"), "");
});
