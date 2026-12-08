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

/** An address whose delegation a retirement cleared, and when its owner last signed a transaction. */
export interface StrandedDelegator {
  stakeAddress: string;
  /** Epoch of the retirement that cleared its delegation: a pool can retire more than once */
  retiringEpoch: number;
  /** Lovelace on the address now */
  amount: number;
  /** Seconds since 1970 of the last transaction that spent one of its outputs, null if none */
  lastTransaction: number | null;
}

/** The addresses still stranded on a retired pool, the largest first. Updated by the API once per epoch. */
export async function getStrandedDelegators(poolHash: string): Promise<StrandedDelegator[]> {
  return (await chainJson<StrandedDelegator[]>(`/retiredPools/${encodeURIComponent(poolHash)}/activity`)) ?? [];
}
