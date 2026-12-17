import { NETWORK } from "@cardano/network";
import { minLovelaceForOutput, positionOutput } from "@cardano/rewards";
import { sendTransaction } from "@cardano/transaction";
import { WalletConnection } from "@cardano/types";
import { Address, BaseAddress, RewardAddress } from "@emurgo/cardano-serialization-lib-browser";

/** What is known about an address something is to be sent to. */
export interface RecipientCheck {
  /** Why nothing can be sent there */
  error?: string;
  /** Lies at a script: what arrives without the data the script expects can be lost */
  script?: boolean;
  /** Key hash of the address, undefined for a script */
  keyHash?: string;
}

/** Whether a payment address can be sent to: well-formed, of this network, and at a key or at a script. */
export function checkRecipient(bech32: string): RecipientCheck {
  let address: Address;
  try {
    address = Address.from_bech32(bech32);
  } catch {
    return { error: "Not a valid address" };
  }
  if (address.network_id() !== NETWORK.id) return { error: `Not an address of ${NETWORK.name}` };
  if (RewardAddress.from_address(address)) return { error: "Not a payment address" };
  const credential = address.payment_cred();
  return credential?.to_scripthash() ? { script: true } : { keyHash: credential?.to_keyhash()?.to_hex() };
}

/**
 * Whether a payment address found for a stake address really belongs to it: its stake part is that stake key, and a
 * key, no script, spends from it. The address comes from a server, so it is compared before anything is sent there.
 */
export function belongsToStakeAddress(bech32: string, stakeAddress: string) {
  try {
    const stake = BaseAddress.from_address(Address.from_bech32(bech32))?.stake_cred().to_hex();
    const expected = RewardAddress.from_address(Address.from_bech32(stakeAddress))?.payment_cred().to_hex();
    return stake != null && stake === expected && checkRecipient(bech32).keyHash != null;
  } catch {
    return false;
  }
}

/** The least ADA an output with these tokens, keyed by `policyId.assetNameHex`, has to carry. */
export const minSendLovelace = (address: string, tokens: Map<string, bigint>) => minLovelaceForOutput(address, tokens);

/** Sends ADA and tokens in one output. */
export async function sendFunds(connection: WalletConnection, address: string, lovelace: bigint, tokens: Map<string, bigint>) {
  return sendTransaction(connection, (txBuilder) => txBuilder.add_output(positionOutput({ address, lovelace, tokens })));
}
