// Networks and protocol parameters. Run with `npm test`.
// local times are written for UTC
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";
import { NETWORK, NETWORKS, unixToEpoch, unixToSlot } from "../app/cardano/network.ts";
import { DEFAULT_PROTOCOL_PARAMS, fraction, largestSizeFee, protocolParamsFrom, scriptFee } from "../app/cardano/protocol.ts";

// ---------------------------------------------------------------------------
// Networks
// ---------------------------------------------------------------------------

test("slots and epochs match the chains", () => {
  const network = (name) => NETWORKS[name];
  // preview node tip on 2026-11-22T10:36:45Z: epoch 1489, slot 128687805
  const now = Date.parse("2026-11-22T10:36:45Z") / 1000;
  assert.equal(unixToSlot(now, network("preview")), 128687805);
  assert.equal(unixToEpoch(now, network("preview")), 1489);
  // the same moment was epoch 327 on preprod and 669 on mainnet
  assert.equal(unixToEpoch(now, network("preprod")), 327);
  assert.equal(unixToEpoch(now, network("mainnet")), 669);
  // first Shelley block of mainnet: slot 4492800 at 2020-07-29T21:44:51Z, start of epoch 208
  const shelley = Date.parse("2020-07-29T21:44:51Z") / 1000;
  assert.equal(unixToSlot(shelley, network("mainnet")), 4492800);
  assert.equal(unixToEpoch(shelley, network("mainnet")), 208);
  // preprod: Shelley started with epoch 4 at slot 86400 on 2022-06-21T00:00:00Z
  const preprodShelley = Date.parse("2022-06-21T00:00:00Z") / 1000;
  assert.equal(unixToSlot(preprodShelley, network("preprod")), 86400);
  assert.equal(unixToEpoch(preprodShelley, network("preprod")), 4);
});

test("the app defaults to mainnet", () => {
  assert.equal(NETWORK.name, "mainnet");
  assert.equal(NETWORK.id, 1);
});

// ---------------------------------------------------------------------------
// Protocol parameters
// ---------------------------------------------------------------------------

test("protocol parameters come from the chain, and a value that makes no sense keeps the known one", () => {
  assert.deepEqual(protocolParamsFrom(null), DEFAULT_PROTOCOL_PARAMS);
  assert.deepEqual(protocolParamsFrom("nonsense"), DEFAULT_PROTOCOL_PARAMS);
  const voted = protocolParamsFrom({ minFeeA: 50, coinsPerUtxoByte: 4000, priceMem: 0.06, somethingElse: 1 });
  assert.equal(voted.minFeeA, 50);
  assert.equal(voted.coinsPerUtxoByte, 4000);
  assert.equal(voted.priceMem, 0.06);
  assert.equal(voted.minFeeB, DEFAULT_PROTOCOL_PARAMS.minFeeB);
  assert.equal("somethingElse" in voted, false);
  // nothing, text, zero, a negative number and a value far off are a mistake of the source
  const broken = protocolParamsFrom({ minFeeA: null, minFeeB: "155381", keyDeposit: 0, maxTxSize: -1, coinsPerUtxoByte: 4_310_000, priceStep: 0.000000001 });
  assert.deepEqual(broken, DEFAULT_PROTOCOL_PARAMS);
});

test("a price is the fraction the chain means by it", () => {
  assert.deepEqual(fraction(0.0577), [577n, 10000n]);
  assert.deepEqual(fraction(0.0000721), [721n, 10000000n]);
  assert.deepEqual(fraction(15), [15n, 1n]);
  assert.deepEqual(fraction(20), [20n, 1n]);
  assert.deepEqual(fraction(1.5), [15n, 10n]);
});

test("the most a transaction can cost follows from its size and its script budgets", () => {
  assert.equal(largestSizeFee(DEFAULT_PROTOCOL_PARAMS), 155381 + 44 * 16384);
  assert.equal(Math.round(scriptFee(DEFAULT_PROTOCOL_PARAMS, [{ mem: 1_000_000, steps: 1_000_000_000 }])), 57700 + 72100);
  assert.equal(scriptFee(DEFAULT_PROTOCOL_PARAMS, []), 0);
});
