/** What a stake key still gets after its wallet has been emptied. Pure, the tests load it with plain Node. */

export interface StakingState {
  registered: boolean;
  currentEpoch: number;
  /** First epoch the latest delegation counts for, two after the one it was made in */
  delegationActiveEpoch?: number | null;
  previousPoolHash?: string | null;
  /** The pool of the latest delegation. It is still named after it has retired */
  pool?: { retiringEpoch?: number | null } | null;
}

/**
 * The epoch whose start brings the last rewards for ADA that leaves the wallet now, null if none are on their way.
 * What is credited to a stake key that is no longer registered goes to the treasury of Cardano.
 *
 * The stake noted at the start of this epoch earns in the next one, and rewards are credited two epochs after the
 * one they were earned in: three epochs from now. A pool that retires is still noted at the start of its retiring
 * epoch, just before it goes, so it earns for the last time in the epoch after and pays three epochs after it retired.
 */
export function lastRewardsEpoch({ registered, currentEpoch, delegationActiveEpoch, previousPoolHash, pool }: StakingState): number | null {
  if (!registered || delegationActiveEpoch == null) return null;
  const latest = currentEpoch + 3;
  const epochs: number[] = [];
  // a delegation made in this very epoch has not been noted yet and earns nothing for what leaves now
  if (delegationActiveEpoch <= currentEpoch + 1) epochs.push(pool?.retiringEpoch != null ? Math.min(latest, pool.retiringEpoch + 3) : latest);
  // the pool before earned until the latest delegation counted
  if (previousPoolHash != null) epochs.push(Math.min(latest, delegationActiveEpoch + 1));
  const last = Math.max(...epochs);
  return last > currentEpoch ? last : null;
}
