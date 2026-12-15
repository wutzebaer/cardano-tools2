// What counts as an address or an id. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isAssetNameHex, isDrepId, isMainnetStakeAddress, isPathPart, isPaymentAddress, isPolicyId, isPoolId, isStakeAddress, isTxHash, MAINNET_STAKE_ADDRESSES } from "../app/cardano/validation.ts";

const STAKE = "stake1u8gnr7qurn3j0k7vmqtv8c3zunppuym0s0s0s9a7pya9pfqdjvep8";
const TEST_STAKE = `stake_test1${STAKE.slice(6)}`;

test("a stake address is taken from mainnet and the testnets, the bot takes mainnet only", () => {
  assert.equal(isStakeAddress(STAKE), true);
  assert.equal(isStakeAddress(TEST_STAKE), true);
  assert.equal(isStakeAddress(`${STAKE}xx`), true);
  assert.equal(isStakeAddress(`${STAKE}${"x".repeat(8)}`), false);
  assert.equal(isStakeAddress(STAKE.slice(0, 40)), false);
  assert.equal(isStakeAddress(` ${STAKE}`), false);
  assert.equal(isStakeAddress(STAKE.toUpperCase()), false);

  assert.equal(isMainnetStakeAddress(STAKE), true);
  assert.equal(isMainnetStakeAddress(TEST_STAKE), false);
  // one character more or less, or one that bech32 does not have
  assert.equal(isMainnetStakeAddress(`${STAKE}q`), false);
  assert.equal(isMainnetStakeAddress(STAKE.slice(0, -1)), false);
  assert.equal(isMainnetStakeAddress(`${STAKE.slice(0, -1)}b`), false);
  assert.equal(isStakeAddress(`${STAKE.slice(0, -1)}b`), true);
});

test("stake addresses are found within a text of several", () => {
  const text = `${STAKE}\n$handle, addr1qxyz ${STAKE}`;
  assert.deepEqual(text.match(MAINNET_STAKE_ADDRESSES), [STAKE, STAKE]);
  assert.equal(text.replace(MAINNET_STAKE_ADDRESSES, "x"), "x\n$handle, addr1qxyz x");
  assert.equal("nothing here".match(MAINNET_STAKE_ADDRESSES), null);
});

test("payment addresses, pools and DReps are known by their prefix and length", () => {
  assert.equal(isPaymentAddress(`addr1${"q".repeat(98)}`), true);
  assert.equal(isPaymentAddress(`addr_test1${"q".repeat(53)}`), true);
  assert.equal(isPaymentAddress("addr1short"), false);
  assert.equal(isPaymentAddress(STAKE), false);

  assert.equal(isPoolId(`pool1${"a".repeat(51)}`), true);
  assert.equal(isPoolId(`pool1${"a".repeat(50)}`), false);
  assert.equal(isPoolId(`pool1${"a".repeat(52)}`), false);
  assert.equal(isPoolId("TOOLS"), false);

  assert.equal(isDrepId("drep13d6sxkyz6st9h65qqrzd8ukpywhr8swe9f6357qntgjqye0gttd"), true);
  assert.equal(isDrepId("drep_always_abstain"), false);
});

test("policy ids, asset names and transaction hashes are lower-case hex of their length", () => {
  assert.equal(isPolicyId("ab".repeat(28)), true);
  assert.equal(isPolicyId("AB".repeat(28)), false);
  assert.equal(isPolicyId("ab".repeat(27)), false);
  assert.equal(isPolicyId(`${"ab".repeat(28)} `), false);

  assert.equal(isAssetNameHex("000de140"), true);
  assert.equal(isAssetNameHex("ab".repeat(32)), true);
  assert.equal(isAssetNameHex("ab".repeat(33)), false);
  assert.equal(isAssetNameHex("abc"), false);
  assert.equal(isAssetNameHex(""), false);

  assert.equal(isTxHash("0f".repeat(32)), true);
  assert.equal(isTxHash("0F".repeat(32)), false);
  assert.equal(isTxHash("0f".repeat(31)), false);
  assert.equal(isTxHash("zz".repeat(32)), false);
});

test("a part of a request path is an id, never something that leaves the part", () => {
  for (const good of ["stake1u9k8maputfwef7kjl6nvguupxcvllplpa967amss06fxwngzsj30w", "asset1abc", "my_handle", "sub@handle", "a.b-c", "$x", 673, "9f"]) assert.equal(isPathPart(good), true, String(good));
  for (const bad of ["", ".", "..", "...", "../x", "a/b", "a?b", "a#b", "a b", "%2e%2e", "a".repeat(201), 1.5, null, undefined]) assert.equal(isPathPart(bad), false, String(bad));
});
