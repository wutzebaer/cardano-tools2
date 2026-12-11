import { getAddressByHandle, getDreps, getPoolAlternatives, getPoolCheck, getPoolPerformance, getRecentRewards, getStakeAddress, getStakeCheck } from "@cardano/dbsync";
import { loadHandles } from "@cardano/handles";
import { POOL_ID } from "@cardano/pool";
import { isPaymentAddress, isStakeAddress } from "@cardano/validation";
import { Finding, pendingDelegation, pickAlternatives, poolFindings, suggestsAlternatives } from "./checkLogic";

type StakeCheck = NonNullable<Awaited<ReturnType<typeof getStakeCheck>>>;
export type PoolCheck = NonNullable<Awaited<ReturnType<typeof getPoolCheck>>>;
export type PoolPerformance = NonNullable<Awaited<ReturnType<typeof getPoolPerformance>>>;
export type EpochReward = NonNullable<Awaited<ReturnType<typeof getRecentRewards>>>[number];

export interface PoolOption {
  pool: PoolCheck;
  performance: PoolPerformance | null;
}

export interface CheckData {
  /** The `$handle` that was asked for or that the address owns, otherwise the stake address */
  label: string;
  stakeAddress: string;
  /** For a stake address the chain has never seen: an unregistered one that holds nothing */
  check: StakeCheck;
  /** False for a stake address the chain has never seen */
  known: boolean;
  performance: PoolPerformance | null;
  /** The rewards paid in each of the last epochs, oldest first; null for an unknown address or if the API cannot tell */
  rewards: EpochReward[] | null;
  /** Name of the DRep the address delegated its vote to, null if it has none or chose no DRep */
  drepName: string | null;
  findings: Finding[];
  /** Pools to move to, filled when the address is not staking or its pool calls for a decision */
  alternatives: PoolOption[];
}

/** Stake address behind a stake address, payment address or `$handle`. */
export async function resolveStakeAddress(input: string): Promise<{ stakeAddress?: string; error?: string }> {
  const value = input.trim();
  if (value.startsWith("$")) {
    const resolved = await getAddressByHandle(value.slice(1).toLowerCase()).catch(() => null);
    if (!resolved?.address) return { error: `The handle ${value} was not found.` };
    return resolved.address.startsWith("stake") ? { stakeAddress: resolved.address } : { error: `The address behind ${value} has no stake key, so it cannot be staked.` };
  }
  if (isStakeAddress(value)) return { stakeAddress: value };
  if (isPaymentAddress(value)) {
    const stakeAddress = await getStakeAddress(value);
    return stakeAddress?.startsWith("stake") ? { stakeAddress } : { error: "This address has no stake key or has never been used, so there is nothing to check." };
  }
  return { error: "Enter a stake address (stake1…), a payment address (addr1…) or a $handle." };
}

/** Everything the check page shows for one address. */
export async function loadCheck(input: string): Promise<CheckData | { error: string }> {
  const { stakeAddress, error } = await resolveStakeAddress(input);
  if (!stakeAddress) return { error: error ?? "Address not found." };

  const found = await getStakeCheck(stakeAddress);
  // a fresh wallet is as good as one that never delegated: it gets the same pools to pick from
  const check: StakeCheck = found ?? { stakeAddress, currentEpoch: 0, registered: false, balance: 0, rewardsAvailable: 0, poolRewards: 0 };
  const pool = check.pool ?? null;
  const [performance, rewards] = await Promise.all([pool ? getPoolPerformance(pool.poolHash) : null, found ? getRecentRewards(stakeAddress) : null]);
  // a delegation made in the last two epochs comes first: until it counts, the pool shown is not the one staked with
  const pending = pool ? pendingDelegation(check, check.currentEpoch) : null;
  const findings = pool ? [...(pending ? [pending] : []), ...poolFindings(pool, performance, check.currentEpoch)] : [];

  let alternatives: PoolOption[] = [];
  if (!pool || suggestsAlternatives(findings)) {
    const [candidates, own] = await Promise.all([getPoolAlternatives(), getPoolCheck(POOL_ID)]);
    const picked = pickAlternatives(candidates, pool?.poolHash, own, stakeAddress);
    alternatives = await Promise.all(picked.map(async (option) => ({ pool: option, performance: await getPoolPerformance(option.poolHash) })));
  }

  // the list of DReps is cached, so the name costs no request of its own most of the time
  const drepName = check.drepId?.startsWith("drep1") ? ((await getDreps()).find((drep) => drep.drepId === check.drepId)?.name ?? null) : null;

  // an address that owns a handle is shown and shared under it as well
  const ownHandle = input.trim().startsWith("$") ? input.trim().slice(1).toLowerCase() : (await loadHandles([stakeAddress]))[stakeAddress];
  return { label: ownHandle ? `$${ownHandle}` : stakeAddress, stakeAddress, check, known: found != null, performance, rewards, drepName, findings, alternatives };
}
