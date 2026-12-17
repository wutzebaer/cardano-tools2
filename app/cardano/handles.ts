"use server";

import { getStakeAddress, getStakeHandles } from "@cardano/dbsync";
import { isPaymentAddress, isStakeAddress } from "@cardano/validation";

/** The API resolves at most this many stake addresses per request. */
const HANDLE_CHUNK = 5000;
/** A page never shows more addresses than this, larger requests are not answered. */
const MAX_ADDRESSES = 20000;
/** Each payment address costs a request of its own to find its stake address: more than these stay addresses. */
const MAX_PAYMENT_ADDRESSES = 20;

/**
 * ADA Handles of stake addresses and of payment addresses with a stake key, keyed by the address as given and without
 * the leading "$". A handle belongs to the wallet: the address shown under it need not be the one that holds it.
 * Handles are decoration: without chain data the result is empty instead of an error.
 */
export async function loadHandles(addresses: string[]): Promise<Record<string, string>> {
  const handles: Record<string, string> = {};
  if (addresses.length > MAX_ADDRESSES) {
    return handles;
  }
  try {
    const paymentAddresses = addresses.filter(isPaymentAddress).slice(0, MAX_PAYMENT_ADDRESSES);
    const stakeOfPayment = await Promise.all(paymentAddresses.map(async (address) => [address, await getStakeAddress(address).catch(() => null)] as const));
    const stakeAddresses = [...new Set([...addresses, ...stakeOfPayment.map(([, stakeAddress]) => stakeAddress ?? "")].filter(isStakeAddress))];
    for (let i = 0; i < stakeAddresses.length; i += HANDLE_CHUNK) {
      for (const { stakeAddress, handle } of await getStakeHandles(stakeAddresses.slice(i, i + HANDLE_CHUNK))) {
        handles[stakeAddress] = handle;
      }
    }
    for (const [address, stakeAddress] of stakeOfPayment) {
      if (stakeAddress && handles[stakeAddress]) handles[address] = handles[stakeAddress];
    }
  } catch {
    return {};
  }
  return handles;
}
