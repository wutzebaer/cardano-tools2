import { chainJson } from "@cardano/chain";

/** A pool that has retired or announced it, and the ADA still delegated to it. */
export interface RetiredPool {
  poolHash: string;
  tickerName: string | null;
  name: string | null;
  /** First epoch without the pool: in the future while the pool still announces it */
  retiringEpoch: number;
  /** Stake addresses still delegated to it that hold ADA */
  delegators: number;
  /** Lovelace on those stake addresses now, rewards not withdrawn left out */
  amount: number;
}

/** Retired and retiring pools with ADA still on them, the latest retirement first. Updated by the API once per epoch. */
export async function getRetiredPools(): Promise<RetiredPool[]> {
  return (await chainJson<RetiredPool[]>("/retiredPools")) ?? [];
}

/** A pool with all its retirements together: the latest, and the earlier ones whose addresses are still stranded too */
export interface RetiredPoolTotal extends RetiredPool {
  /** Earlier retirements of the pool, the latest first: it registered again after each */
  earlierEpochs: number[];
}

/** One entry per pool: delegators and ADA of all its retirements added up, the epoch of the latest one */
export function totalPerPool(retirements: RetiredPool[]): RetiredPoolTotal[] {
  const pools = new Map<string, RetiredPoolTotal>();
  for (const retirement of [...retirements].sort((a, b) => b.retiringEpoch - a.retiringEpoch)) {
    const pool = pools.get(retirement.poolHash);
    if (!pool) {
      pools.set(retirement.poolHash, { ...retirement, earlierEpochs: [] });
      continue;
    }
    pool.delegators += retirement.delegators;
    pool.amount += retirement.amount;
    pool.earlierEpochs.push(retirement.retiringEpoch);
  }
  return [...pools.values()];
}

/** An address whose delegation a retirement cleared, and when its owner last signed a transaction. */
export interface StrandedDelegator {
  stakeAddress: string;
  /** Epoch of the retirement that cleared its delegation: a pool can retire more than once */
  retiringEpoch: number;
  /** Lovelace on the address now */
  amount: number;
  /** Seconds since 1970 of the last transaction that spent one of its outputs, null if none */
  lastTransaction: number | null;
  /** The retired pool the address is stranded on */
  poolHash: string;
}

/**
 * The addresses still stranded on a retired pool, or on all of them without one, the largest first. Those of all
 * pools are many: the API lists the 20,000 largest, so a minimum keeps the list whole. Updated once per epoch.
 */
export async function getStrandedDelegators(poolHash?: string, minLovelace = 0): Promise<StrandedDelegator[]> {
  const query = new URLSearchParams({ minAmount: String(Math.max(0, Math.round(minLovelace))) });
  if (poolHash) query.set("poolHash", poolHash);
  return (await chainJson<StrandedDelegator[]>(`/strandedDelegators?${query}`)) ?? [];
}

/** The retirement epoch given to the addresses of a pool that goes on: it has none */
export const NOT_RETIRING = 0;

/**
 * The addresses that delegate to a pool that has announced no retirement, for an operator that only said so elsewhere.
 * The largest ones, at most 3,000. Reading them can take half a minute the first time.
 */
export async function getPoolDelegators(poolHash: string): Promise<StrandedDelegator[]> {
  const delegators = (await chainJson<Omit<StrandedDelegator, "retiringEpoch" | "poolHash">[]>(`/pool/${encodeURIComponent(poolHash)}/delegators`)) ?? [];
  return delegators.map((delegator) => ({ ...delegator, retiringEpoch: NOT_RETIRING, poolHash }));
}
