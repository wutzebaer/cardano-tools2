// with its extension, so that the tests can load this module with plain Node
import { NETWORK } from "../cardano/network.ts";

/** Slot 0 of the network in Unix time, one slot is one second. */
export const SLOT_ZERO_UNIX = NETWORK.slotZeroUnix;

/** Behind the chain by less than this, the data counts as current. */
export const LAG_TOLERATED_SECONDS = 600;

/** What the site tells its visitors about the state of its chain data. */
export type SyncStatus =
  | { kind: "ok" }
  /** The database is being rebuilt and holds no data yet, until about untilUnix if known */
  | { kind: "rebuild"; untilUnix?: number }
  /** db-sync is catching up: the data shows the chain as of asOfUnix, current in about secondsLeft if known */
  | { kind: "syncing"; asOfUnix: number; secondsLeft?: number };

/**
 * The rebuild a script announces on the Pushgateway while the database is down:
 * `cardano_dbsync_rebuild_until <unix>`, 0 when the end cannot be estimated. Null without such a line.
 */
export function rebuildOf(metrics: string): { untilUnix?: number } | null {
  const match = metrics.match(/^cardano_dbsync_rebuild_until(?:\{[^}]*\})?\s+(\S+)/m);
  if (!match) return null;
  const until = Number(match[1]);
  return { untilUnix: Number.isFinite(until) && until > 0 ? Math.round(until) : undefined };
}

/**
 * The status from the slot db-sync has reached and how fast it moves (slots per second over the last minutes), or the
 * announced rebuild when db-sync reports nothing. Its own numbers win: once it syncs again, a rebuild notice left on
 * the Pushgateway no longer matters.
 */
export function syncStatus(rebuild: { untilUnix?: number } | null, dbSlot: number | null, slotsPerSecond: number | null, nowUnix: number): SyncStatus {
  if (dbSlot == null) return rebuild ? { kind: "rebuild", untilUnix: rebuild.untilUnix } : { kind: "ok" };
  const lag = nowUnix - SLOT_ZERO_UNIX - dbSlot;
  if (lag < LAG_TOLERATED_SECONDS) return { kind: "ok" };
  return { kind: "syncing", asOfUnix: dbSlot + SLOT_ZERO_UNIX, secondsLeft: secondsLeft(lag, slotsPerSecond) };
}

/** Faster than this db-sync does not sync: such a rate comes from a gap or a restart of the series it is measured on. */
export const FASTEST_SLOTS_PER_SECOND = 2000;

/**
 * How long catching up takes at the measured speed, undefined when that speed says nothing. Doubled, because
 * db-sync gets slower towards the tip: later epochs hold more per slot. An estimate below an hour for more than a
 * day of lag is not believed either.
 */
function secondsLeft(lag: number, slotsPerSecond: number | null) {
  if (slotsPerSecond == null || slotsPerSecond > FASTEST_SLOTS_PER_SECOND) return undefined;
  // the tip moves on by one slot a second while db-sync catches up
  const gain = slotsPerSecond - 1;
  if (gain <= 0.05) return undefined;
  const estimate = Math.round((lag / gain) * 2);
  return estimate < 3600 && lag > 86400 ? undefined : estimate;
}

/** "less than an hour", "about 5 hours", "about 3 days" */
export function roughDuration(seconds: number) {
  const hours = Math.round(seconds / 3600);
  if (seconds < 3600) return "less than an hour";
  if (hours < 48) return `about ${hours} ${hours === 1 ? "hour" : "hours"}`;
  return `about ${Math.round(seconds / 86400)} days`;
}

const day = (unix: number) => new Date(unix * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** The banner text, null when there is nothing to say. */
export function bannerText(status: SyncStatus, nowUnix: number): string | null {
  if (status.kind === "rebuild") {
    const back = status.untilUnix && status.untilUnix > nowUnix ? `, back in ${roughDuration(status.untilUnix - nowUnix)}` : "";
    return `The chain database of this site is being rebuilt${back}. Until then balances, tokens and history cannot be loaded; your wallet and the blockchain itself are not affected.`;
  }
  if (status.kind === "syncing") {
    const left = status.secondsLeft ? `, current again in ${roughDuration(status.secondsLeft)}` : "";
    return `The chain data of this site is catching up: it shows the state of ${day(status.asOfUnix)}${left}. Until then balances and history may be incomplete.`;
  }
  return null;
}
