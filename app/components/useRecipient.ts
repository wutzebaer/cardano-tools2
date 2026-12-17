"use client";

import { getReturnAddresses } from "@cardano/dbsync";
import { belongsToStakeAddress, checkRecipient } from "@cardano/send";
import { isStakeAddress } from "@cardano/validation";
import { AddressInput, useAddressInput } from "@components/HandleAddress";
import { useEffect, useState } from "react";

export interface Recipient extends AddressInput {
  /** The stake address that was typed */
  stakeAddress?: string;
  /** The address lies at a script */
  script?: boolean;
  /** Payment key hash of the address */
  keyHash?: string;
}

/**
 * A field for who receives something: a payment address, a `$handle` or a stake address. Nothing can be sent to a stake
 * address itself, so it stands for the first payment address seen on chain with its stake key, which any wallet that
 * owns the key shows as its own. Addresses that cannot be sent to come with an error.
 */
export function useRecipient(input: string): Recipient {
  const typed = input.trim();
  const stakeAddress = isStakeAddress(typed) ? typed : undefined;
  const direct = useAddressInput(stakeAddress ? "" : typed);
  const [found, setFound] = useState<{ stakeAddress: string; address: string | null; failed?: boolean } | null>(null);

  useEffect(() => {
    if (!stakeAddress) return;
    let cancelled = false;
    getReturnAddresses([stakeAddress])
      .then((addresses) => ({ stakeAddress, address: addresses.find((entry) => entry.stakeAddress === stakeAddress)?.address ?? null }))
      .catch(() => ({ stakeAddress, address: null, failed: true }))
      .then((result) => {
        if (!cancelled) setFound(result);
      });
    return () => {
      cancelled = true;
    };
  }, [stakeAddress]);

  if (stakeAddress) {
    if (found?.stakeAddress !== stakeAddress) return { address: "", stakeAddress, resolving: true };
    const error = found.failed
      ? "The address could not be looked up, try again in a moment"
      : !found.address
        ? "No payment address of this stake address is known yet, ask for one that starts with addr1"
        : !belongsToStakeAddress(found.address, stakeAddress)
          ? "No safe payment address was found for this stake address, ask for one that starts with addr1"
          : undefined;
    return error ? { address: "", stakeAddress, resolving: false, error } : { address: found.address!, stakeAddress, resolving: false, keyHash: checkRecipient(found.address!).keyHash };
  }

  if (!direct.address || direct.error) return direct;
  const { error, script, keyHash } = checkRecipient(direct.address);
  if (error) return { ...direct, address: "", error };
  // a handle that is for sale lies at the contract of the marketplace, not with its owner
  if (script && direct.handle) return { ...direct, address: "", error: `${direct.handle} lies at a smart contract right now, for example because it is for sale. Ask for an address instead` };
  return { ...direct, script, keyHash };
}
