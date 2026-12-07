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

/** Retired and retiring pools with ADA still on them, the latest retirement first. Updated by the API every hour. */
export async function getRetiredPools(): Promise<RetiredPool[]> {
  return (await chainJson<RetiredPool[]>("/retiredPools")) ?? [];
}
