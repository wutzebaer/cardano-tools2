/** What a transaction may pay above its minimum fee when no change fits, before it counts as losing the wallet's ADA */
export const MAX_FEE_SURPLUS = 100_000n;

interface Amount {
  to_str(): string;
}

/** The part of the transaction builder this needs, the same in the browser and the Node.js library */
interface ChangeBuilder<A> {
  add_change_if_needed(address: A): boolean;
  get_fee_if_set(): Amount | undefined;
  min_fee(): Amount;
}

/**
 * Adds the change. When what is left is below the minimum an output has to hold, the library quietly pays it as fee:
 * up to an ADA lost, e.g. a burn whose only input carries the token's 1.1 ADA. That throws instead, so the caller
 * takes another input. The message says "not enough ADA", which callers read as a shortfall.
 */
export function addChangeOrThrow<A>(builder: ChangeBuilder<A>, address: A) {
  if (builder.add_change_if_needed(address)) return;
  const fee = BigInt(builder.get_fee_if_set()?.to_str() ?? "0");
  const surplus = fee - BigInt(builder.min_fee().to_str());
  if (surplus > MAX_FEE_SURPLUS) {
    throw new Error(`Not enough ADA for the change: ${Number(surplus) / 1e6} ADA would go to the fee instead`);
  }
}
