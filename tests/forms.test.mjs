// What the forms make of what is typed into them. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { attributeErrors, buildTokens, sortAttributes, traitValues, uniqueAssetName } from "../app/drop/dropTokenLogic.ts";
import { resolvePool } from "../app/rewards/rewardsFormLogic.ts";

test("a pool is named by its id or by a ticker only one pool has", () => {
  const id = `pool1${"a".repeat(51)}`;
  const pools = [
    { tickerName: "TOOLS", poolHash: "pool1tools" },
    { tickerName: " twin ", poolHash: "pool1one" },
    { tickerName: "TWIN", poolHash: "pool1two" },
  ];
  assert.equal(resolvePool(` ${id} `, pools), id);
  assert.equal(resolvePool("tools", pools), "pool1tools");
  assert.equal(resolvePool("twin", pools), undefined);
  assert.equal(resolvePool("NOPE", pools), undefined);
  assert.equal(resolvePool("", pools), undefined);
});

test("every token of a drop gets an asset name of its own", () => {
  const taken = new Set();
  assert.equal(uniqueAssetName("Robot #1", taken, 1), "Robot1");
  assert.equal(uniqueAssetName("Robot #1", taken, 2), "Robot12");
  assert.equal(uniqueAssetName("Robot #1", taken, 3), "Robot13");
  // a name without a usable character is numbered
  assert.equal(uniqueAssetName("###", taken, 7), "Token0007");
  assert.deepEqual([...taken], ["Robot1", "Robot12", "Robot13", "Token0007"]);
});

test("an attribute is named once and not like what the token sets itself", () => {
  assert.equal(attributeErrors([{ key: "eyes", value: "blue" }, { key: "", value: "x" }, { key: " hat ", value: "" }]), undefined);
  assert.equal(attributeErrors([{ key: "eyes", value: "blue" }, { key: " eyes", value: "red" }]), '"eyes" is used twice');
  assert.equal(attributeErrors([{ key: "image", value: "x" }]), '"image" is set by the token itself');
});

test("the values of a trait are offered once each", () => {
  assert.deepEqual(traitValues({ name: "eyes", values: " blue, red ,, blue" }), ["blue", "red"]);
  assert.deepEqual(traitValues({ name: "eyes", values: "" }), []);
});

test("an imported list comes back as attributes for all and traits, the rest stays with its token", () => {
  const sorted = sortAttributes([
    { artist: "Ada", eyes: "blue", hat: "top", rank: 1, story: "long, with a comma" },
    { artist: "Ada", eyes: "red", rank: 2, story: "short" },
  ]);
  assert.deepEqual(sorted.common, [{ key: "artist", value: "Ada" }]);
  // a text that differs, and one only some tokens have
  assert.deepEqual(sorted.traits, [
    { name: "eyes", values: "blue, red" },
    { name: "hat", values: "top" },
  ]);
});

test("the tokens of a drop carry kept metadata, then the attributes for all, then their own", () => {
  const draft = { id: "1", assetName: "Robot1", name: "Robot #1", image: "ipfs://Qm1", mediaType: "", attributes: [{ key: " eyes ", value: "blue" }, { key: "hat", value: " " }, { key: "artist", value: "Bob" }], kept: { rank: 1, name: "old" } };
  assert.deepEqual(buildTokens([draft], [{ key: "artist", value: "Ada" }, { key: "", value: "ignored" }]), [
    { assetName: "Robot1", metadata: { rank: 1, name: "Robot #1", artist: "Bob", eyes: "blue", image: "ipfs://Qm1" } },
  ]);
});
