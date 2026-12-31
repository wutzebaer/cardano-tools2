// Closing a wallet. Run with `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";
import { lastRewardsEpoch } from "../app/close/lateRewards.ts";

const staking = { registered: true, currentEpoch: 676, delegationActiveEpoch: 349, previousPoolHash: null, pool: { retiringEpoch: null } };
const last = (changes) => lastRewardsEpoch({ ...staking, ...changes });

test("the last rewards come three epochs after the wallet was emptied", () => {
  // the stake noted at the start of 676 earns in 677, credited two epochs later
  assert.equal(last({}), 679);
  // delegated in the last epoch: noted at the start of this one
  assert.equal(last({ delegationActiveEpoch: 677 }), 679);
});

test("nothing is on its way to a stake key that earns nothing", () => {
  assert.equal(last({ registered: false }), null);
  assert.equal(last({ delegationActiveEpoch: undefined, pool: undefined }), null);
  // delegated for the first time in this epoch: not noted yet
  assert.equal(last({ delegationActiveEpoch: 678 }), null);
});

test("a new delegation leaves the rewards of the pool before", () => {
  assert.equal(last({ delegationActiveEpoch: 678, previousPoolHash: "pool1a" }), 679);
});

test("a retired pool pays for the last time three epochs after it retired", () => {
  // seen on mainnet: a pool retired in 666 made its last blocks in 667, its delegators got the last rewards in 669
  assert.equal(last({ currentEpoch: 667, pool: { retiringEpoch: 666 } }), 669);
  assert.equal(last({ pool: { retiringEpoch: 637 } }), null);
  assert.equal(last({ pool: { retiringEpoch: 637 }, previousPoolHash: "pool1a" }), null);
  assert.equal(last({ pool: { retiringEpoch: 673 } }), null);
  assert.equal(last({ pool: { retiringEpoch: 674 } }), 677);
  assert.equal(last({ pool: { retiringEpoch: 675 } }), 678);
  assert.equal(last({ pool: { retiringEpoch: 676 } }), 679);
  assert.equal(last({ pool: { retiringEpoch: 690 } }), 679);
});
