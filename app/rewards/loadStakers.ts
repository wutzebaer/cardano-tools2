"use server";

import { chainJson } from "@cardano/chain";
import { getEpochStake, getPoolOwners, getReturnAddresses } from "@cardano/dbsync";

/** The API resolves at most this many stake addresses per request. */
const RETURN_ADDRESS_CHUNK = 5000;

export interface LoadedStaker {
  stakeAddress: string;
  address: string;
  /** Active stake in lovelace */
  amount: number;
}

export interface LoadedStakers {
  stakers: LoadedStaker[];
  /** Stake addresses of the owners of the pool: the operator's own pledge, which a reward usually leaves out */
  owners: string[];
}

/**
 * Delegators of a pool in an epoch together with the payment address their reward goes to. With `stranded` the
 * addresses still delegated to a pool that has retired, with the ADA they hold now instead of a stake snapshot.
 */
export async function loadStakers(poolHash: string, epoch: number, stranded = false): Promise<LoadedStakers> {
  const delegators = stranded
    ? chainJson<{ stakeAddress: string; amount: number }[]>(`/retiredPools/${encodeURIComponent(poolHash)}/delegators`).then((list) => list ?? [])
    : getEpochStake(poolHash, epoch);
  const [stakes, owners] = await Promise.all([delegators, getPoolOwners(poolHash)]);
  const stakeAddresses = [...new Set(stakes.map((stake) => stake.stakeAddress))];

  const returnAddresses = new Map<string, string>();
  for (let i = 0; i < stakeAddresses.length; i += RETURN_ADDRESS_CHUNK) {
    for (const { stakeAddress, address } of await getReturnAddresses(stakeAddresses.slice(i, i + RETURN_ADDRESS_CHUNK))) {
      returnAddresses.set(stakeAddress, address);
    }
  }

  const stakers = stakes.flatMap((stake) => {
    const address = returnAddresses.get(stake.stakeAddress);
    return address ? [{ stakeAddress: stake.stakeAddress, address, amount: stake.amount }] : [];
  });
  return { stakers, owners };
}
