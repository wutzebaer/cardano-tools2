// The Telegram alerts. Run with `npm test`.
// local times are written for UTC
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";
import { alertMessage, alertsOf, listMessage, lockAlerts, locksOf, mayPreview, newAlerts, parseCommand, pendingLocksLine, QUANTUM_START, watchSummary, welcomeMessage } from "../app/alerts/alertLogic.ts";

const WATCHED = "stake1u8gnr7qurn3j0k7vmqtv8c3zunppuym0s0s0s9a7pya9pfqdjvep8";

test("the bot takes a stake address from the link of the site, as a plain message and with commands", () => {
  assert.deepEqual(parseCommand(`/start ${WATCHED}`), { kind: "subscribe", stakeAddress: WATCHED });
  assert.deepEqual(parseCommand(`  ${WATCHED}  `), { kind: "subscribe", stakeAddress: WATCHED });
  assert.deepEqual(parseCommand("/start"), { kind: "help" });
  // a preview is for the one who made the pool's group, in the private chat: never in a group, never for anybody else
  assert.equal(mayPreview("private", "creator"), true);
  assert.equal(mayPreview("supergroup", "creator"), false);
  assert.equal(mayPreview("group", "creator"), false);
  assert.equal(mayPreview("private", "administrator"), false);
  assert.equal(mayPreview("private", "member"), false);
  assert.equal(mayPreview("private", undefined), false);
  assert.equal(mayPreview(undefined, "creator"), false);
  assert.deepEqual(parseCommand("/start stake1tooshort"), { kind: "unknown" });
  assert.deepEqual(parseCommand("/LIST"), { kind: "list" });
  assert.deepEqual(parseCommand("/list@CardanoToolsBot"), { kind: "list" });
  assert.deepEqual(parseCommand("/stop"), { kind: "stop" });
  assert.deepEqual(parseCommand("/stop all"), { kind: "stop" });
  assert.deepEqual(parseCommand("/stop 2"), { kind: "stop", index: 2 });
  assert.deepEqual(parseCommand("/stop 0"), { kind: "unknown" });
  assert.deepEqual(parseCommand("hello"), { kind: "unknown" });
});

test("alerts are what calls for attention: pool problems and warnings, and a missing choice about the vote", () => {
  const pool = { poolHash: "pool1a", ticker: "ABC" };
  const findings = [
    { level: "warning", title: "This pool retires in epoch 672", text: "soon" },
    { level: "info", title: "This pool is close to saturation", text: "97 %" },
  ];
  assert.deepEqual(alertsOf({ registered: true, pool, drepId: "drep_always_abstain" }, findings).map((alert) => alert.key), ["pool:pool1a:This pool retires in epoch 672"]);
  assert.deepEqual(alertsOf({ registered: true, pool, drepId: null }, [{ level: "ok", title: "Nothing stands out", text: "" }]).map((alert) => alert.key), ["no-vote"]);
  assert.deepEqual(alertsOf({ registered: false }, findings).map((alert) => alert.key), ["unregistered"]);
  assert.deepEqual(alertsOf({ registered: true, pool: null }, []).map((alert) => alert.key), ["undelegated"]);
});

test("an alert is reported once, again when it changes and again for another pool", () => {
  const retiring = (epoch, poolHash = "pool1a") => alertsOf({ registered: true, pool: { poolHash }, drepId: "drep1x" }, [{ level: "warning", title: `This pool retires in epoch ${epoch}`, text: "" }]);
  const known = retiring(672).map((alert) => alert.key);
  assert.equal(newAlerts(known, retiring(672)).length, 0);
  assert.equal(newAlerts(known, retiring(673)).length, 1);
  assert.equal(newAlerts(known, retiring(672, "pool1b")).length, 1);
  assert.equal(newAlerts([], retiring(672)).length, 1);
});

test("the bot's messages name the address, the pool and the page with the details", () => {
  const alerts = alertsOf({ registered: true, pool: { poolHash: "pool1a", ticker: "ABC" }, drepId: null }, []);
  const welcome = welcomeMessage(WATCHED, { registered: true, pool: { poolHash: "pool1a", ticker: "ABC" } }, alerts, "https://cardano-tools.io");
  assert.match(welcome, /Watching stake1u8gnr7…djvep8, staked with \[ABC\]\./);
  assert.match(welcome, /• The choice about the voting rights is open/);
  assert.match(welcome, new RegExp(`https://cardano-tools.io/check/${WATCHED}`));
  assert.match(welcomeMessage(WATCHED, { registered: true, pool: { poolHash: "pool1a" } }, [], "https://x"), /Nothing stands out right now/);
  assert.match(alertMessage(WATCHED, alerts, "https://cardano-tools.io"), /^News for stake1u8gnr7…djvep8:\n\nThe choice about the voting rights is open\n/);
  assert.match(listMessage([{ stakeAddress: WATCHED }]), /1\. stake1u8gnr7/);
  const summary = watchSummary({ registered: true, pool: { poolHash: "pool1a", ticker: "ABC" } }, alerts, [{ txHash: "aa", txIndex: 0, unlockSlot: 1000, lovelace: 1, tokens: 0 }], 999, 1591566291);
  assert.equal(summary, "staked with [ABC], The choice about the voting rights is open, 1 timelock closed, the next opens 2020-06-07 22:01 UTC");
  assert.equal(watchSummary({ registered: false }, alertsOf({ registered: false }, []), [], 0, 0), "not staking, no timelocks");
  assert.match(listMessage([{ stakeAddress: WATCHED, summary }]), /djvep8\nNow: staked with \[ABC\].*\n\nFor each I write when its pool retires/);
  assert.match(listMessage([]), /not watching any address/);
});

test("the bot finds the locks of an address and reports each once it has opened", () => {
  const SLOT_ZERO = 1591566291;
  const rows = [
    // a lock of ADA with one token, made by a transaction that names its slot
    { txHash: "aa", txIndex: 0, owningAddress: "addr1zlock", value: 25_000_000 },
    { txHash: "aa", txIndex: 0, owningAddress: "addr1zlock", value: 1, maPolicyId: "f0" },
    { txHash: "bb", txIndex: 1, owningAddress: "addr1zlater", value: 5_000_000 },
    // a script output of another kind, and the wallet's ordinary ADA
    { txHash: "cc", txIndex: 0, owningAddress: "addr1zcontract", value: 2_000_000 },
    { txHash: "aa", txIndex: 1, owningAddress: "addr1qchange", value: 9_000_000 },
  ];
  const locks = locksOf(rows, (txHash) => ({ aa: 1000, bb: 5000 })[txHash]);
  assert.deepEqual(locks, [
    { txHash: "aa", txIndex: 0, unlockSlot: 1000, lovelace: 25_000_000, tokens: 1 },
    { txHash: "bb", txIndex: 1, unlockSlot: 5000, lovelace: 5_000_000, tokens: 0 },
  ]);

  assert.deepEqual(lockAlerts(locks, 999, SLOT_ZERO, "https://x"), []);
  const opened = lockAlerts(locks, 1000, SLOT_ZERO, "https://x");
  assert.deepEqual(opened.map((alert) => alert.key), ["lock:aa#0"]);
  assert.equal(opened[0].text, "25 ₳ and a token, locked until 2020-06-07 22:01 UTC, can be taken back now: https://x/timelock");
  // known after the first message, and gone once the output is spent
  assert.equal(newAlerts(["lock:aa#0"], opened).length, 0);
  assert.equal(lockAlerts(locksOf(rows.slice(2), () => 5000), 1000, SLOT_ZERO, "https://x").length, 0);

  assert.equal(pendingLocksLine(locks, 999, SLOT_ZERO), "2 timelocks are still closed, the next opens 2020-06-07 22:01 UTC. I write when one opens.");
  assert.equal(pendingLocksLine(locks, 1000, SLOT_ZERO), "1 timelock is still closed, the next opens 2020-06-07 23:08 UTC. I write when one opens.");
  assert.equal(pendingLocksLine(locks, 5000, SLOT_ZERO), undefined);

  // a message about a lock alone does not point to the staking check
  assert.doesNotMatch(alertMessage(WATCHED, opened, "https://x"), /other pools/);
  assert.match(welcomeMessage(WATCHED, { registered: true, pool: { poolHash: "pool1a" } }, [], "https://x", "1 timelock is still closed."), /Nothing stands out right now\.\n\n1 timelock is still closed\./);
});

test("a DRep that retired or went inactive is an alert, once per DRep and stage", () => {
  const pool = { poolHash: "pool1a", ticker: "ABC" };
  const keys = (drepId, drepStatus) => alertsOf({ registered: true, pool, drepId, drepStatus }, []).map((alert) => alert.key);
  assert.deepEqual(keys("drep1x", "active"), []);
  assert.deepEqual(keys("drep1x", "inactive"), ["drep:drep1x:inactive"]);
  assert.deepEqual(keys("drep1x", "retired"), ["drep:drep1x:retired"]);
  assert.deepEqual(keys("drep_always_abstain", null), []);
  // going from inactive to retired is news, and so is the same trouble with another DRep
  assert.equal(newAlerts(keys("drep1x", "inactive"), alertsOf({ registered: true, pool, drepId: "drep1x", drepStatus: "retired" }, [])).length, 1);
  assert.equal(newAlerts(keys("drep1x", "inactive"), alertsOf({ registered: true, pool, drepId: "drep1y", drepStatus: "inactive" }, [])).length, 1);
  assert.equal(newAlerts(keys("drep1x", "inactive"), alertsOf({ registered: true, pool, drepId: "drep1x", drepStatus: "inactive" }, [])).length, 0);
});

test("a chat can ask for the message about the quantum-safe address, and the list names it", () => {
  assert.deepEqual(parseCommand(`/start ${QUANTUM_START}`), { kind: "quantum" });
  assert.deepEqual(parseCommand("/quantum"), { kind: "quantum" });
  assert.deepEqual(parseCommand("/watch quantum"), { kind: "unknown" });
  assert.match(listMessage([], true), /quantum-safe[\s\S]*\/stop/);
  assert.match(listMessage([{ stakeAddress: WATCHED }], true), /quantum-safe/);
  assert.doesNotMatch(listMessage([]), /quantum/);
  assert.doesNotMatch(listMessage([{ stakeAddress: WATCHED }]), /quantum/);
});
