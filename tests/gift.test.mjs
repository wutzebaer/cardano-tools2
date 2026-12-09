// Gift links. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Ed25519KeyHash, NativeScript, NativeScripts, ScriptAny, ScriptPubkey } from "@emurgo/cardano-serialization-lib-nodejs";
import {
  giftAmountError,
  giftFragment,
  giftMetadata,
  giftScriptHash,
  giftTermsFromMetadata,
  messageFromMetadata,
  MIN_GIFT_LOVELACE,
  parseGiftFragment,
} from "../app/cardano/giftScript.ts";

const CLAIM = "406d6b77e423ce1acb989ab000a42a04f82a2ddcdefbc2e6681cb276";
const SENDER = "1c12f03c1ef2e935acc35ec2e6f96c650fd3bfba3e96550504d53361";
const STAKE = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c";

function libraryHash(claim, sender) {
  const scripts = NativeScripts.new();
  for (const keyHash of [claim, sender]) scripts.add(NativeScript.new_script_pubkey(ScriptPubkey.new(Ed25519KeyHash.from_hex(keyHash))));
  return NativeScript.new_script_any(ScriptAny.new(scripts)).hash().to_hex();
}

test("the hash of a gift script is the one the serialization library computes", () => {
  assert.equal(giftScriptHash({ claimKeyHash: CLAIM, senderKeyHash: SENDER }), libraryHash(CLAIM, SENDER));
  assert.equal(giftScriptHash({ claimKeyHash: SENDER, senderKeyHash: CLAIM }), libraryHash(SENDER, CLAIM));
  assert.throws(() => giftScriptHash({ claimKeyHash: "406d", senderKeyHash: SENDER }));
});

test("the terms of a gift are read back from the metadata of its transaction", () => {
  const terms = { claimKeyHash: CLAIM, senderKeyHash: SENDER, stakeKeyHash: STAKE };
  assert.deepEqual(giftTermsFromMetadata(JSON.stringify([{ msg: ["Merry Christmas"] }, giftMetadata(terms)])), [terms]);
  // an enterprise address has no stake key
  const withoutStake = { ...terms, stakeKeyHash: null };
  assert.deepEqual(giftTermsFromMetadata(JSON.stringify([giftMetadata(withoutStake)])), [withoutStake]);
  assert.deepEqual(giftTermsFromMetadata('[{"gift":{"c":"x","s":"y"}}]'), []);
  assert.deepEqual(giftTermsFromMetadata(`[{"gift":{"c":"${CLAIM}","s":"${SENDER}","k":"zz"}}]`), []);
  assert.deepEqual(giftTermsFromMetadata("not json"), []);
  assert.deepEqual(giftTermsFromMetadata(undefined), []);
});

test("the message of a gift is read from its CIP-20 lines", () => {
  assert.equal(messageFromMetadata('[{"gift":{}},{"msg":["Merry Christmas,","from Peter"]}]'), "Merry Christmas,\nfrom Peter");
  assert.equal(messageFromMetadata('[{"msg":"not lines"}]'), "");
  assert.equal(messageFromMetadata(null), "");
});

test("a gift link carries the claim key and the transaction, and nothing else is taken for one", () => {
  const secret = Uint8Array.from({ length: 32 }, (_, i) => (i * 37 + 250) % 256);
  const txHash = "71d744d5f782c1463e5a658e47cac826e9e4df5f09937d393fc331b6b14319d2";
  const fragment = giftFragment({ secret, txHash });
  assert.match(fragment, /^[A-Za-z0-9_-]{43}\.[0-9a-f]{64}$/);
  assert.deepEqual(parseGiftFragment(`#${fragment}`), { secret, txHash });
  assert.equal(parseGiftFragment(""), null);
  assert.equal(parseGiftFragment(`${fragment}.x`), null);
  assert.equal(parseGiftFragment(`${fragment.slice(0, 40)}.${txHash}`), null);
  assert.equal(parseGiftFragment(`${fragment.split(".")[0]}.${txHash.slice(1)}`), null);
  assert.equal(parseGiftFragment(`a+b/${fragment.slice(4)}`), null);
});

test("a gift holds enough to pay for its own claim", () => {
  assert.equal(giftAmountError(MIN_GIFT_LOVELACE), undefined);
  assert.match(giftAmountError(MIN_GIFT_LOVELACE - 1n), /At least 2/);
  assert.equal(giftAmountError(5_000_000n, 4_000_000n), "More than in wallet");
});
