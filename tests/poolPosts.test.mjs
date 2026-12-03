// The posts about the pool. Run with `npm test`.
// local times are written for UTC
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";
import { BLOCK_CONFIRMATIONS, blockCaption, isBlockDue, battleLines, battleNote, battlesByEpoch, chanceOfAtLeast, duePoolPosts, epochStartNote, FUN_FACTS, funFact, planFunFact, shortAda, formatStake, initialPoolPostState, luck, planCaption, resultCaption, scheduledBlocks } from "../app/alerts/poolPosts.ts";

test("the bot reads the scheduled blocks per epoch from the leaderlog metrics", () => {
  const metrics = [
    "# TYPE cardano_leaderlog_scheduled_blocks untyped",
    'cardano_leaderlog_scheduled_blocks{epoch="669",instance="",job="leaderlog"} 1',
    'cardano_leaderlog_scheduled_blocks{instance="",job="leaderlog",epoch="670"} 0',
    'cardano_leaderlog_scheduled_blocks{epoch="671",instance="",job="leaderlog"} NaN',
    'other_metric{epoch="672"} 5',
  ].join("\n");
  assert.deepEqual([...scheduledBlocks(metrics)], [[669, 1], [670, 0]]);
});

test("a plan is posted once the leaderlog is there, a result once the chain has left the epoch", () => {
  const start = initialPoolPostState(669);
  assert.deepEqual(start, { plan: 669, result: 668 });
  // nothing about the past, and no plan before the leaderlog
  assert.deepEqual(duePoolPosts(start, 669, 669, new Map([[669, 1]])), []);
  assert.deepEqual(duePoolPosts(start, 669, 669, new Map([[670, 2]])), [{ kind: "plan", epoch: 670, post: true }]);
  // an epoch without a block is ticked off without a post
  assert.deepEqual(duePoolPosts(start, 669, 669, new Map([[670, 0]])), [{ kind: "plan", epoch: 670, post: false }]);
  assert.deepEqual(duePoolPosts({ plan: 670, result: 668 }, 669, 669, new Map([[670, 2]])), []);
  // the clock is in 670, the chain data follows a moment later
  assert.deepEqual(duePoolPosts({ plan: 670, result: 668 }, 670, 669, new Map()), []);
  assert.deepEqual(duePoolPosts({ plan: 670, result: 668 }, 670, 670, new Map()), [{ kind: "result", epoch: 669, post: true }]);
});

test("the posts say what was scheduled and made, next to what the stake lets expect", () => {
  const facts = { epoch: 670, blocks: 2, stake: 737_207_901_965, delegators: 209, expectedBlocks: 0.7399 };
  assert.equal(luck(2, 0.7399), 270);
  assert.equal(luck(2, null), undefined);
  assert.equal(formatStake(facts.stake), "737,208 ₳");
  assert.equal(planCaption("TOOLS", facts, 2, "https://x"), "[TOOLS] is scheduled for 2 blocks in epoch 670.\nIts stake lets expect 0.74, so the epoch is a lucky one with 270 %.\n\nhttps://x/pool");
  assert.equal(
    resultCaption("TOOLS", facts, 2, "https://x"),
    "[TOOLS] forged 2 of 2 scheduled blocks in epoch 670.\nIts stake let expect 0.74, that is 270 % of the average.\nThe rewards of the epoch reach the delegators in two epochs.\n\nhttps://x/pool"
  );
  assert.equal(resultCaption("TOOLS", { ...facts, blocks: 0, expectedBlocks: null }, undefined, "https://x"), "[TOOLS] forged 0 blocks in epoch 670.\n\nhttps://x/pool");
});

test("a block of the pool is told once it is safe on the chain, and never twice", () => {
  const block = { blockNo: 14_259_322, epoch: 670, hash: "ab", transactions: 1, lovelaceMoved: 3_072_989_599, epochBlocks: 2, lifetimeBlocks: 579, confirmations: 6 };
  assert.equal(
    blockCaption("TOOLS", block, 2, "https://x/block/ab"),
    "🔨 [TOOLS] forged block 14,259,322.\nIt is block 2 of 2 scheduled in epoch 670 and carries 1 transaction moving 3.1K ADA.\nThat makes 579 blocks in the life of the pool.\n\nhttps://x/block/ab"
  );
  // without a plan, or with one that names fewer blocks than were made, the plan is left out
  assert.match(blockCaption("TOOLS", { ...block, transactions: 0 }, undefined, "u"), /It is block 2 of the pool in epoch 670 and is empty, nobody was waiting with a transaction\./);
  assert.match(blockCaption("TOOLS", { ...block, epochBlocks: 3, transactions: 14 }, 2, "u"), /block 3 of the pool in epoch 670 and carries 14 transactions moving/);
  const state = { plan: 671, result: 669 };
  assert.equal(isBlockDue(state, block), false, "a first look tells nothing about the past");
  assert.equal(isBlockDue({ ...state, block: 14_259_322 }, block), false, "told already");
  assert.equal(isBlockDue({ ...state, block: 14_250_000 }, { ...block, confirmations: BLOCK_CONFIRMATIONS - 1 }), false, "too fresh");
  assert.equal(isBlockDue({ ...state, block: 14_250_000 }, block), true);
});

test("the bot reads the battles of finished epochs and names who took a block", () => {
  const metrics = [
    'cardano_leaderlog_battles_evaluated{epoch="668",instance="",job="battles"} 1',
    'cardano_leaderlog_missed_blocks{epoch="668",instance="",job="battles"} 0',
    'cardano_leaderlog_battles_evaluated{epoch="669",instance="",job="battles"} 1',
    'cardano_leaderlog_lost_battles{epoch="669",instance="",job="battles",kind="slot",winner="CF3",winner_pool="pool1l0e"} 1',
    'cardano_leaderlog_lost_battles{epoch="669",instance="",job="battles",kind="height",winner="pool1abcdefg",winner_pool="pool1abcdefg"} 2',
    'cardano_leaderlog_missed_blocks{epoch="669",instance="",job="battles"} 1',
    'cardano_leaderlog_scheduled_blocks{epoch="670",instance="",job="leaderlog"} 2',
  ].join("\n");
  const battles = battlesByEpoch(metrics);
  assert.deepEqual([...battles.keys()], [668, 669]);
  assert.deepEqual(battles.get(668), { lost: [], missed: 0 });
  assert.equal(battleNote(battles.get(668)), "");
  assert.equal(battleNote(undefined), "");
  assert.equal(battleNote(battles.get(669)), "lost to [CF3], pool1abcdefg · 1 missed");
  assert.deepEqual(battleLines(669, battles.get(669)), [
    "One block went to [CF3] in a slot battle: both pools were leader in the same slot and the draw favoured them.",
    "2 blocks went to pool1abcdefg in a height battle: their block reached the network first.",
    "One block was missed by our node.",
    "🔥🔱 Pitchforks are being sharpened in the direction of [CF3] and pool1abcdefg.",
  ]);
  const facts = { epoch: 669, blocks: 1, stake: 736_926_000_000, delegators: 209, expectedBlocks: 0.74 };
  assert.equal(
    resultCaption("TOOLS", facts, 2, "https://x", { lost: [{ kind: "slot", winner: "CF3", count: 1 }], missed: 0 }),
    "[TOOLS] forged 1 of 2 scheduled blocks in epoch 669.\nOne block went to [CF3] in a slot battle: both pools were leader in the same slot and the draw favoured them.\n🔥🔱 Pitchforks are being sharpened in the direction of [CF3].\nIts stake let expect 0.74, that is 135 % of the average.\nThe rewards of the epoch reach the delegators in two epochs.\n\nhttps://x/pool"
  );
});

test("every epoch tells another little fact, and a fact without anything to say passes on", () => {
  const numbers = {
    epoch: 669, blocks: 1, transactions: 10, lovelaceMoved: 574_185_199_826, fees: 3_732_476, largestTransaction: 517_823_218_595, blockFill: 0.2506,
    lastBlockNo: 14_228_406, tokenOutputs: 75, scriptRuns: 12, tokensMinted: 3, networkBlocks: 21_516, registeredEpoch: 255, lifetimeBlocks: 577,
    epochsWithBlocks: 193, blockStreak: 1, previousStake: 736_929_848_031, previousDelegators: 209, stakeRank: 966, rankedPools: 2666, delegatorRewards: 185_639_630_110,
  };
  assert.equal(FUN_FACTS.length, 20);
  assert.equal(shortAda(574_185_199_826), "574.2K");
  assert.equal(shortAda(3_732_476), "3.73");
  // with a block every fact but the streak, the delegators and a stake change of 3.8 ADA has something to say
  const told = FUN_FACTS.map((make) => make(numbers, 736_926_000_000, 209)).filter(Boolean);
  assert.equal(told.length, 17);
  for (const fact of told) assert.ok(fact.value.length <= 11 && fact.label === fact.label.toUpperCase() && fact.sentence.startsWith("Fun fact: "), JSON.stringify(fact));
  // 669 % 20 = 9: the block height
  assert.deepEqual(funFact(numbers, 736_926_000_000, 209), { label: "BLOCK HEIGHT", value: "#14,228,406", note: "our latest block", sentence: "Fun fact: our latest block is number 14,228,406 of the Cardano chain." });
  // 671 % 20 = 11 is the streak, too short here: the next fact speaks
  assert.equal(funFact(numbers, 736_926_000_000, 209, 671).label, "EPOCHS WITH A BLOCK");
  // an epoch without a block skips the facts about blocks
  const empty = { ...numbers, blocks: 0, transactions: 0, lovelaceMoved: 0, fees: 0, largestTransaction: null, blockFill: null, lastBlockNo: null, tokenOutputs: 0, scriptRuns: 0, tokensMinted: 0 };
  assert.equal(funFact(empty, 736_926_000_000, 209, 660).label, "LIFETIME BLOCKS");
  assert.equal(funFact(null, 1, 1), null);
  // a plan tells the odds of its luck or a fact from the history
  assert.equal(Math.round(chanceOfAtLeast(2, 0.74) * 1000), 170);
  assert.equal(Math.round(chanceOfAtLeast(1, 0.74) * 1000), 523);
  assert.deepEqual(planFunFact(numbers, 736_926_000_000, 209, 2, 0.74, 670, 0), { label: "ODDS", value: "1 in 6", note: "chance of 2+ blocks", sentence: "Fun fact: only about 1 in 6 epochs brings the pool 2 or more blocks." });
  assert.equal(planFunFact(numbers, 736_926_000_000, 209, 1, 0.74, 670, 0).value, "52 %");
  assert.equal(planFunFact(numbers, 736_926_000_000, 209, 2, 0.74, 670, 1).label, "LIFETIME BLOCKS");
  assert.equal(planFunFact(null, 1, 1, 2, 0.74, 670, 1).label, "ODDS");
  // the plan says when its epoch starts, in UTC
  assert.equal(epochStartNote(Date.UTC(2026, 10, 28, 21, 45) / 1000), "starts Sat 21:45 UTC");
  // dull numbers pass on: a largest transfer of 30 ADA is no fact (index 3), the next one speaks
  const dull = { ...numbers, largestTransaction: 30_000_000, blockFill: 0.05 };
  assert.equal(funFact(dull, 736_926_000_000, 209, 3).label, "TOKEN OUTPUTS");
  // the share of blocks says the number once, as a percentage
  assert.deepEqual([FUN_FACTS[17](numbers, 1, 1).value, FUN_FACTS[17](numbers, 1, 1).note], ["0.0046 %", "of all 21,516 blocks"]);
  // a preview starts where it likes: 0 is the transactions
  assert.equal(funFact(numbers, 736_926_000_000, 209, 0).label, "TRANSACTIONS");
});
