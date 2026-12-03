// Timelocks. Run with `npm test`.
// local times are written for UTC
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";
import { candidateUnlockTimes, DAY_SECONDS, FIRST_UNLOCK_UNIX, MAX_LOCK_DAYS, timelockMetadata, timeScriptHash, unlockSlotsFromMetadata, unlockTimeError } from "../app/cardano/timelockScript.ts";

test("the hash of a key-and-time script matches a policy id on mainnet", () => {
  // policy 6733c80f… is `all [sig 406d6b77…, before 235435464]`
  assert.equal(timeScriptHash("406d6b77e423ce1acb989ab000a42a04f82a2ddcdefbc2e6681cb276", "before", 235435464), "6733c80f1aff3eef2faec1f73207794911fc912cf3485cbc44fc1a54");
  // hash of the same script with "after", from cardano-cli
  assert.equal(timeScriptHash("406d6b77e423ce1acb989ab000a42a04f82a2ddcdefbc2e6681cb276", "after", 235435464), "7d4911eb74bf5b4181b549d54ed11029fd339e5a28fc96d87d8347f8");
  assert.throws(() => timeScriptHash("406d", "after", 1));
});

test("the unlock slot of a lock is read from the metadata of its transaction", () => {
  assert.deepEqual(unlockSlotsFromMetadata(JSON.stringify([timelockMetadata(207195309)])), [207195309]);
  // next to other metadata, e.g. a message
  assert.deepEqual(unlockSlotsFromMetadata('[{"msg":["hi"]},{"timelock":5}]'), [5]);
  assert.deepEqual(unlockSlotsFromMetadata('[{"timelock":"5"},{"timelock":-1},{"timelock":1.5},null,7]'), []);
  assert.deepEqual(unlockSlotsFromMetadata(""), []);
  assert.deepEqual(unlockSlotsFromMetadata(undefined), []);
  assert.deepEqual(unlockSlotsFromMetadata("not json"), []);
  assert.deepEqual(unlockSlotsFromMetadata('{"timelock":5}'), []);
});

test("a lock ends in the future and within the longest time", () => {
  const now = Date.UTC(2027, 5, 15, 13, 30) / 1000;
  assert.equal(unlockTimeError(now + 300, now), undefined);
  assert.ok(unlockTimeError(now, now));
  assert.ok(unlockTimeError(NaN, now));
  assert.equal(unlockTimeError(now + MAX_LOCK_DAYS * DAY_SECONDS, now), undefined);
  assert.ok(unlockTimeError(now + MAX_LOCK_DAYS * DAY_SECONDS + 60, now));
});

test("locks without metadata are looked for at every midnight a lock of the first version could end", () => {
  const now = Date.UTC(2027, 5, 15, 13, 30) / 1000;
  const candidates = new Set(candidateUnlockTimes(now));
  const tomorrow = Date.UTC(2027, 5, 16) / 1000;
  assert.ok(candidates.has(FIRST_UNLOCK_UNIX));
  assert.ok(candidates.has(tomorrow));
  assert.ok(candidates.has(tomorrow + (MAX_LOCK_DAYS - 1) * DAY_SECONDS));
});
