// Tidying a wallet. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as lib from "@emurgo/cardano-serialization-lib-nodejs";
import { bundleAssets, BUNDLE_SIZE, COLLATERAL_LOVELACE, planTidy, worthTidying } from "../app/cardano/tidyPlan.ts";

const ADA = 1_000_000n;
const PARAMS = { minFeeA: 44, minFeeB: 155381, coinsPerUtxoByte: 4310, poolDeposit: 500_000_000, keyDeposit: 2_000_000, maxValueSize: 5000, maxTxSize: 16384 };
const TTL = 200_000_000;

const keyHash = (byte) => lib.Ed25519KeyHash.from_hex(byte.repeat(28));
const addressOf = (byte) => lib.BaseAddress.new(1, lib.Credential.from_keyhash(keyHash(byte)), lib.Credential.from_keyhash(keyHash("ee"))).to_address();
const OWN = addressOf("11");
const policy = (n) => n.toString(16).padStart(2, "0").repeat(28);
const nameHex = (text) => Buffer.from(text).toString("hex");

let counter = 0;
/** An output of the wallet: lovelace and tokens as [policyId, name as text, quantity]. */
function utxo(lovelace, tokens = [], address = OWN) {
  const value = lib.Value.new(lib.BigNum.from_str(`${lovelace}`));
  if (tokens.length > 0) {
    const multiAsset = lib.MultiAsset.new();
    for (const [policyId, name, quantity] of tokens) {
      multiAsset.set_asset(lib.ScriptHash.from_hex(policyId), lib.AssetName.new(Buffer.from(name)), lib.BigNum.from_str(`${quantity}`));
    }
    value.set_multiasset(multiAsset);
  }
  const hash = (++counter).toString(16).padStart(64, "0");
  return lib.TransactionUnspentOutput.new(lib.TransactionInput.new(lib.TransactionHash.from_hex(hash), 0), lib.TransactionOutput.new(address, value));
}

/** Lovelace and tokens of outputs, the tokens as "policy.name" -> quantity. */
function totals(outputs) {
  let lovelace = 0n;
  const tokens = {};
  for (const output of outputs) {
    lovelace += BigInt(output.amount().coin().to_str());
    const multiAsset = output.amount().multiasset();
    if (!multiAsset) continue;
    const policies = multiAsset.keys();
    for (let p = 0; p < policies.len(); p++) {
      const assets = multiAsset.get(policies.get(p));
      const names = assets.keys();
      for (let n = 0; n < names.len(); n++) {
        const key = `${policies.get(p).to_hex()}.${Buffer.from(names.get(n).name()).toString("hex")}`;
        tokens[key] = (tokens[key] ?? 0n) + BigInt(assets.get(names.get(n)).to_str());
      }
    }
  }
  return { lovelace, tokens };
}
const outputsOf = (tx) => Array.from({ length: tx.body().outputs().len() }, (_, i) => tx.body().outputs().get(i));
const inputsOf = (tx) => Array.from({ length: tx.body().inputs().len() }, (_, i) => tx.body().inputs().get(i).to_hex());

test("tokens are bundled by policy, small policies share an output and a large one is cut into full ones", () => {
  const small = [1, 2, 3, 4, 5].flatMap((p) => [0, 1].map((n) => ({ policyId: policy(p), name: nameHex(`t${n}`), quantity: 1n })));
  assert.deepEqual(bundleAssets(small).map((bundle) => bundle.length), [10]);

  const large = Array.from({ length: 70 }, (_, n) => ({ policyId: policy(9), name: nameHex(`n${String(n).padStart(3, "0")}`), quantity: 1n }));
  const bundles = bundleAssets([...small, ...large]);
  // two full bundles of the large policy, what is left of it shares one with the small policies
  assert.deepEqual(bundles.map((bundle) => bundle.length), [BUNDLE_SIZE, BUNDLE_SIZE, 20]);
  assert.equal(bundles.flat().length, 80);
  // a policy that fits stays in one piece
  const two = bundleAssets([...Array.from({ length: 20 }, (_, n) => ({ policyId: policy(1), name: nameHex(`a${n}`), quantity: 1n })), ...Array.from({ length: 20 }, (_, n) => ({ policyId: policy(2), name: nameHex(`b${n}`), quantity: 1n }))]);
  assert.deepEqual(two.map((bundle) => new Set(bundle.map((asset) => asset.policyId)).size), [1, 1]);
});

test("a scattered wallet becomes one output of tokens, three for collateral and one with the rest, and nothing is lost", () => {
  const wallet = [
    ...Array.from({ length: 10 }, (_, n) => utxo(1_500_000n, [[policy(1), `nft${n}`, 1]], addressOf(n % 2 ? "11" : "22"))),
    utxo(1_400_000n, [[policy(2), "coin", 500]]),
    utxo(1_400_000n, [[policy(2), "coin", 250]]),
    utxo(50n * ADA),
    utxo(20n * ADA),
    utxo(2n * ADA),
  ];
  const plan = planTidy(lib, wallet, OWN, PARAMS, TTL);
  assert.equal(plan.transactions.length, 1);
  const outputs = outputsOf(plan.transactions[0]);
  assert.equal(outputs.length, 5);
  assert.ok(outputs.every((output) => output.address().to_hex() === OWN.to_hex()));
  assert.equal(outputs.filter((output) => !output.amount().multiasset() && BigInt(output.amount().coin().to_str()) === COLLATERAL_LOVELACE).length, 3);

  const before = totals(wallet.map((unspent) => unspent.output()));
  const after = totals(outputs);
  assert.deepEqual(after.tokens, before.tokens);
  assert.equal(after.tokens[`${policy(2)}.${nameHex("coin")}`], 750n);
  assert.equal(after.lovelace + plan.fee, before.lovelace);
  assert.ok(plan.fee > 150_000n && plan.fee < 1_000_000n, `fee ${plan.fee}`);

  assert.deepEqual({ ...plan.before, boundLovelace: undefined }, { utxos: 15, tokenUtxos: 12, collateral: 0, boundLovelace: undefined });
  assert.deepEqual({ ...plan.after, boundLovelace: undefined }, { utxos: 5, tokenUtxos: 1, collateral: 3, boundLovelace: undefined });
  assert.ok(plan.after.boundLovelace < 3n * ADA, `bound ${plan.after.boundLovelace}`);
  assert.equal(plan.before.boundLovelace, 17_800_000n);
  assert.ok(worthTidying(plan.before, plan.after));

  // tidied once, there is nothing left to do
  const tidied = outputs.map((output, i) => lib.TransactionUnspentOutput.new(lib.TransactionInput.new(lib.TransactionHash.from_hex("ab".repeat(32)), i), output));
  const again = planTidy(lib, tidied, OWN, PARAMS, TTL);
  assert.equal(worthTidying(again.before, again.after), false);
});

test("with little ADA fewer outputs are set aside for collateral, with none the tokens are bundled all the same", () => {
  const some = planTidy(lib, [utxo(2n * ADA, [[policy(1), "a", 1]]), utxo(2n * ADA, [[policy(1), "b", 1]]), utxo(9n * ADA)], OWN, PARAMS, TTL);
  // 13 ADA: one output of 5 is set aside, and the rest of about 6.6 is small enough to serve as collateral as well
  assert.equal(some.after.utxos, 3);
  assert.equal(some.after.collateral, 2);
  assert.equal(outputsOf(some.transactions[0]).filter((output) => BigInt(output.amount().coin().to_str()) === COLLATERAL_LOVELACE).length, 1);

  const none = planTidy(lib, [utxo(1_500_000n, [[policy(1), "a", 1]]), utxo(1_500_000n, [[policy(1), "b", 1]])], OWN, PARAMS, TTL);
  assert.equal(none.transactions.length, 1);
  assert.deepEqual([none.after.utxos, none.after.tokenUtxos, none.after.collateral], [2, 1, 0]);
});

test("a wallet too large for one transaction is tidied in several, each output spent exactly once", () => {
  const wallet = [...Array.from({ length: 400 }, (_, n) => utxo(1_500_000n, [[policy(n % 7), `token-number-${n}`, 1]])), utxo(100n * ADA)];
  const plan = planTidy(lib, wallet, OWN, PARAMS, TTL);
  assert.ok(plan.transactions.length > 1, `${plan.transactions.length} transactions`);
  const spent = plan.transactions.flatMap(inputsOf);
  assert.equal(spent.length, 401);
  assert.equal(new Set(spent).size, 401);
  for (const tx of plan.transactions) assert.ok(tx.to_bytes().length <= PARAMS.maxTxSize, `size ${tx.to_bytes().length}`);
  const before = totals(wallet.map((unspent) => unspent.output()));
  const after = totals(plan.transactions.flatMap(outputsOf));
  assert.deepEqual(after.tokens, before.tokens);
  assert.equal(after.lovelace + plan.fee, before.lovelace);
  assert.ok(plan.after.utxos < 40, `${plan.after.utxos} outputs`);
  assert.ok(plan.after.boundLovelace < plan.before.boundLovelace / 5n);
});

test("an output with a datum stays where it is", () => {
  const marked = utxo(3n * ADA, [[policy(1), "kept", 1]]);
  const output = marked.output();
  output.set_data_hash(lib.DataHash.from_hex("cd".repeat(32)));
  const withDatum = lib.TransactionUnspentOutput.new(marked.input(), output);
  const plan = planTidy(lib, [withDatum, utxo(1_500_000n, [[policy(2), "a", 1]]), utxo(1_500_000n, [[policy(2), "b", 1]]), utxo(30n * ADA)], OWN, PARAMS, TTL);
  assert.equal(plan.untouched, 1);
  assert.ok(!plan.transactions.flatMap(inputsOf).includes(withDatum.input().to_hex()));
  // the kept output, one bundle, three for collateral and the rest
  assert.deepEqual([plan.after.utxos, plan.after.tokenUtxos, plan.after.collateral], [6, 2, 3]);
});
