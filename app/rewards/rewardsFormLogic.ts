// with its extension, so that the tests can load this module with plain Node
import { isPoolId } from "../cardano/validation.ts";

export interface Pool {
  tickerName: string;
  poolHash: string;
}

/** Accepts a pool id or the ticker of a pool. */
export function resolvePool(input: string, pools: Pool[]) {
  const value = input.trim();
  if (isPoolId(value)) return value;
  const matches = pools.filter((pool) => pool.tickerName?.trim().toLowerCase() === value.toLowerCase());
  return matches.length === 1 ? matches[0].poolHash : undefined;
}
