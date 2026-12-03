// How the texts of the site write ADA amounts. Run with `npm test`.
// local times are written for UTC
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";
import { shortAda, formatStake } from "../app/alerts/poolPosts.ts";
import { lockAlerts } from "../app/alerts/alertLogic.ts";
import { poolFindings } from "../app/check/checkLogic.ts";
import { actionTitle } from "../app/votes/governanceLogic.ts";
import { formatAda } from "../app/cardano/format.ts";

const ADA = 1_000_000;
const healthyPool = { poolHash: "pool1a", margin: 0.01, fixedCost: 170 * ADA, pledge: 0, activeStake: 5_000_000 * ADA, delegators: 100, saturationStake: 78_000_000 * ADA };
const steadyResults = { fromEpoch: 658, toEpoch: 667, roa: 2.2, networkRoa: 2.1, lifetimeBlocks: 500, blocks: Array.from({ length: 12 }, (_, i) => ({ epoch: 658 + i, blocks: 3 })) };

test("every text writes its ADA amounts the way it always did", () => {
  // the staking check: whole ADA
  const full = poolFindings({ ...healthyPool, activeStake: 80_000_000 * ADA, nextFixedCost: 340_400_000 }, steadyResults, 669);
  assert.equal(full[0].text, "It holds 80,000,000 ₳, 2.56 % more than the 78,000,000 ₳ a pool is rewarded for. The excess earns nothing, which lowers the return of every delegator.");
  assert.equal(full[1].title, "The fixed fee rises to 340 ₳ per epoch");
  assert.equal(full[1].text, "It is 170 ₳ now and shared by all delegators of the pool.");
  // the posts about the pool: whole ADA for the stake, few characters for the facts
  assert.deepEqual([formatStake(1_499_999), formatStake(500_000), formatStake(0)], ["1 ₳", "1 ₳", "0 ₳"]);
  assert.deepEqual(
    [9_994_000, 10_500_000, -10_500_000, 999_400_000, 1_000_000_000, -2_340_000_000_000, 1_234_000_000_000_000, 0].map(shortAda),
    ["9.99", "11", "-11", "999", "1K", "-2.3M", "1.2B", "0"]
  );
  // the bot: up to two decimals
  const lock = (lovelace) => lockAlerts([{ txHash: "aa", txIndex: 0, unlockSlot: 1, lovelace, tokens: 0 }], 1000, 0, "https://x")[0].text.split(", locked")[0];
  assert.deepEqual([lock(25_500_000), lock(1_234_567_890), lock(1_000)], ["25.5 ₳", "1,234.57 ₳", "0 ₳"]);
  // governance: whole ADA
  assert.equal(actionTitle({ type: "TreasuryWithdrawals", withdrawal: 1_500_000 }), "Treasury withdrawal of 2 ₳");
  // the pages: one or two decimals, the sign kept on the line of its number
  assert.deepEqual([formatAda(-1_500_000), formatAda(1_000), formatAda(12_345_678_900_000)], ["-1.5\xa0₳", "0.0\xa0₳", "12,345,678.9\xa0₳"]);
});
