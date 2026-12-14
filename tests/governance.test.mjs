// Governance. Run with `npm test`.
// local times are written for UTC
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";
import { actionStatus, actionTitle, poolsVoteOn, sortActions, voteOfAddress, voteOfPool } from "../app/votes/governanceLogic.ts";
import { monthCsv, monthTotals, rewardEntries } from "../app/tax/rewardReport.ts";

const EPOCH = 432000;
const epochStart = (epoch) => new Date((1506203091 + epoch * EPOCH) * 1000).toISOString();
const rewardRow = (epoch, rewards, operations = ["REWARD_member"]) => ({ timestamp: epochStart(epoch), epoch, rewards, operations });

const govAction = (patch = {}) => ({ type: "InfoAction", submittedEpoch: 664, expiresEpoch: 671, ...patch });

test("an action is open until it expires, and its outcome counts once it has one", () => {
  assert.equal(actionStatus(govAction(), 669).state, "open");
  assert.match(actionStatus(govAction(), 669).text, /2 epochs, about 10 days/);
  assert.match(actionStatus(govAction(), 671).text, /ends with this epoch/);
  assert.equal(actionStatus(govAction(), 672).state, "expired");
  assert.equal(actionStatus(govAction({ expiredEpoch: 671, droppedEpoch: 672 }), 673).label, "Not approved");
  assert.equal(actionStatus(govAction({ ratifiedEpoch: 670 }), 670).label, "Approved");
  assert.equal(actionStatus(govAction({ ratifiedEpoch: 670, enactedEpoch: 671 }), 672).state, "enacted");
  assert.equal(actionStatus(govAction({ droppedEpoch: 668 }), 669).state, "dropped");
});

test("an action without readable metadata is described by what it is", () => {
  assert.equal(actionTitle({ type: "ParameterChange", title: "  Reduce minPoolCost  " }), "Reduce minPoolCost");
  assert.equal(actionTitle({ type: "TreasuryWithdrawals", title: null, withdrawal: 600_000_000_000 }), "Treasury withdrawal of 600,000 ₳");
  assert.equal(actionTitle({ type: "InfoAction", title: "" }), "Poll without a readable title");
});

test("a vote reads differently for who votes and for what is voted on", () => {
  assert.equal(voteOfAddress("drep", "Yes", "open"), "voted yes");
  assert.equal(voteOfAddress("drep", "Abstain", "enacted"), "abstained");
  assert.equal(voteOfAddress("drep", null, "open"), "has not voted yet");
  assert.equal(voteOfAddress("drep", null, "expired"), "did not vote");
  assert.equal(voteOfAddress("abstain", null, "open"), "does not take part");
  assert.match(voteOfAddress("none", null, "open"), /not counted/);

  assert.equal(poolsVoteOn("TreasuryWithdrawals"), false);
  assert.equal(poolsVoteOn("HardForkInitiation"), true);
  assert.equal(voteOfPool("TreasuryWithdrawals", null, "open"), "pools do not vote on this");
  assert.equal(voteOfPool("InfoAction", "Abstain", "open"), "abstained");
  assert.equal(voteOfPool("InfoAction", null, "open"), "has not voted yet");
  assert.equal(voteOfPool("InfoAction", null, "expired"), "did not vote");
});

test("open actions come first, the one submitted last on top, then the closed ones newest first", () => {
  const actions = [
    govAction({ title: "closed old", expiresEpoch: 660, expiredEpoch: 660 }),
    govAction({ title: "open old", submittedEpoch: 664, expiresEpoch: 671 }),
    govAction({ title: "closed new", expiresEpoch: 668, enactedEpoch: 669 }),
    govAction({ title: "open new, earlier that epoch", submittedEpoch: 668, submittedUnix: 1000, expiresEpoch: 675 }),
    govAction({ title: "open new, later that epoch", submittedEpoch: 668, submittedUnix: 2000, expiresEpoch: 675 }),
  ];
  assert.deepEqual(sortActions(actions, 669).map((action) => action.title), ["open new, later that epoch", "open new, earlier that epoch", "open old", "closed new", "closed old"]);
});

test("the rewards of a year are totalled per month, with a line for a month without a payout", () => {
  // paid out on 30 Dec 2024, 4 Jan, 9 Jan and 15 Mar 2025
  const entries = rewardEntries([rewardRow(529, 10_000_000), rewardRow(530, 20_000_000), rewardRow(531, 30_000_000), rewardRow(544, 5_000_000)], (unix) => (unix < Date.UTC(2025, 1, 1) / 1000 ? 0.5 : undefined), EPOCH);
  assert.deepEqual(entries.map((entry) => entry.payoutTime.slice(0, 10)), ["2024-12-30", "2025-01-04", "2025-01-09", "2025-03-15"]);
  assert.deepEqual(monthTotals(entries, 2025), [
    { month: "2025-01", rewards: 2, lovelace: 50_000_000, fiat: 25, unpriced: 0 },
    { month: "2025-02", rewards: 0, lovelace: 0, fiat: 0, unpriced: 0 },
    { month: "2025-03", rewards: 1, lovelace: 5_000_000, fiat: 0, unpriced: 1 },
  ]);
  assert.deepEqual(monthTotals(entries, 2024).map((month) => month.month), ["2024-12"]);
  assert.deepEqual(monthTotals(entries, 2023), []);
  assert.equal(monthCsv(monthTotals(entries, 2025), "EUR").split("\r\n")[1], "2025-01,2,50.000000,25.00,0");
});
