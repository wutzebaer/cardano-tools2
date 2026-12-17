// How the tokens of a wallet are grouped to pick from. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { groupTokens, searchTokens } from "../app/components/tokenGroups.ts";

const token = (name, policyId, { quantity = 1n, collection, registry } = {}) => ({ name, asset: { policyId, quantity }, collection: collection ? { name: collection } : {}, registry });
const wallet = [
  token("Ape #10", "aa", { collection: "Zoo" }),
  token("Ape #9", "aa", { collection: "Zoo" }),
  token("NIGHT", "bb", { quantity: 5_000_000n, registry: { ticker: "NIGHT" } }),
  token("Lonely", "cc"),
  token("b", "dd"),
  token("a", "dd"),
  token("Bear", "ee", { collection: "Arctic" }),
  token("Alone", "ff"),
];

test("tokens are grouped: currencies, collections by name, policies without a name, single ones", () => {
  assert.deepEqual(
    groupTokens(wallet).map((group) => [group.title ?? group.policyId, group.tokens.map((entry) => entry.name)]),
    [
      ["Currencies", ["NIGHT"]],
      ["Arctic", ["Bear"]],
      ["Zoo", ["Ape #9", "Ape #10"]],
      ["dd", ["a", "b"]],
      ["Other tokens", ["Alone", "Lonely"]],
    ]
  );
  assert.deepEqual(groupTokens([]), []);
});

test("tokens are found by name, collection and policy id", () => {
  const names = (query) => searchTokens(wallet, query).map((entry) => entry.name);
  assert.deepEqual(names("zoo"), ["Ape #10", "Ape #9"]);
  assert.deepEqual(names(" night "), ["NIGHT"]);
  assert.deepEqual(names("ff"), ["Alone"]);
  assert.equal(names("").length, wallet.length);
});
