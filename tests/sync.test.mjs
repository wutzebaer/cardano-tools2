// The banner about the state of the chain data. Run with `npm test`.
// local times are written for UTC
process.env.TZ = "UTC";

import assert from "node:assert/strict";
import { test } from "node:test";

import { bannerText, rebuildOf, roughDuration, SLOT_ZERO_UNIX, syncStatus } from "../app/sync/syncStatus.ts";

test("the sync banner tells a rebuild and a lag apart", () => {
  const now = 1796300000;
  const slotNow = now - SLOT_ZERO_UNIX;
  // current, or behind by a few minutes: nothing to say, even with a rebuild notice left on the Pushgateway
  assert.deepEqual(syncStatus(null, slotNow - 60, 1, now), { kind: "ok" });
  assert.deepEqual(syncStatus({ untilUnix: now + 3600 }, slotNow - 60, 1, now), { kind: "ok" });
  // no numbers from db-sync and no notice: no banner rather than a false alarm
  assert.deepEqual(syncStatus(null, null, null, now), { kind: "ok" });
  // the database is down for a rebuild
  const rebuild = rebuildOf('# TYPE cardano_dbsync_rebuild_until untyped\ncardano_dbsync_rebuild_until{instance="",job="dbsync-rebuild"} 1796318000\n');
  assert.deepEqual(rebuild, { untilUnix: 1796318000 });
  assert.equal(rebuildOf("cardano_leaderlog_scheduled_blocks 2\n"), null);
  assert.deepEqual(rebuildOf("cardano_dbsync_rebuild_until 0\n"), { untilUnix: undefined });
  assert.match(bannerText(syncStatus(rebuild, null, null, now), now), /being rebuilt, back in about 5 hours\./);
  // catching up 30 days behind at 61 slots a second: 60 gained a second makes 12 hours, doubled because it gets slower
  const syncing = syncStatus(null, slotNow - 30 * 86400, 61, now);
  assert.equal(syncing.kind, "syncing");
  assert.equal(syncing.secondsLeft, 86400);
  assert.match(bannerText(syncing, now), /state of 3 Nov 2026, current again in about 24 hours\./);
  // a speed measured across a restart of the series is absurd or negative: no estimate rather than a wrong one
  assert.equal(syncStatus(null, slotNow - 139 * 86400, 19791, now).secondsLeft, undefined);
  assert.equal(syncStatus(null, slotNow - 139 * 86400, -2062, now).secondsLeft, undefined);
  assert.equal(syncStatus(null, slotNow - 139 * 86400, null, now).secondsLeft, undefined);
  assert.match(bannerText(syncStatus(null, slotNow - 139 * 86400, 19791, now), now), /state of 17 Jul 2026\. Until then/);
  // 139 days behind at 302 slots a second: 11 hours by the numbers, told as about a day
  assert.match(bannerText(syncStatus(null, slotNow - 139 * 86400, 302, now), now), /current again in about 22 hours\./);
  // never "less than an hour" for more than a day of lag
  assert.equal(syncStatus(null, slotNow - 2 * 86400, 1900, now).secondsLeft, undefined);
  assert.equal(syncStatus(null, slotNow - 3600, 11, now).secondsLeft, 720);
  // stuck: no estimate
  assert.equal(syncStatus(null, slotNow - 3600, 1, now).secondsLeft, undefined);
  assert.deepEqual([roughDuration(1800), roughDuration(3600), roughDuration(5 * 86400)], ["less than an hour", "about 1 hour", "about 5 days"]);
  assert.equal(bannerText({ kind: "ok" }, now), null);
});
