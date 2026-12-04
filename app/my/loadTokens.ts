"use server";

import { Answer, answer, UserError } from "@cardano/answer";
import { getAddressByHandle, getAddressTokens } from "@cardano/dbsync";
import { IS_MAINNET } from "@cardano/network";
import { getRegistryEntries, RegistryListEntry, registrySubject } from "@cardano/tokenRegistry";
import { TokenListItem } from "@cardano/types";
import { isListed } from "@cardano/technicalToken";
import { CollectionInfo, getCollectionInfos } from "@cardano/wayup";

/** Collection names are looked up one request per policy, so only for the first few. */
const MAX_COLLECTION_LOOKUPS = 40;

export type AddressTokens = {
  address: string;
  tokens: TokenListItem[];
  collections: Record<string, CollectionInfo>;
  /** What the token registry knows about the fungible tokens, by policy and asset name. */
  registry: Record<string, RegistryListEntry>;
};

/** Tokens held by a stake address, payment address or `$handle`. */
export async function loadAddressTokens(input: string): Promise<Answer<AddressTokens>> {
  return answer(async () => {
    let address = input.trim();
    if (address.startsWith("$")) {
      const resolved = await getAddressByHandle(address.slice(1).toLowerCase()).catch(() => null);
      if (!resolved?.address) {
        throw new UserError(`The handle ${address} was not found`);
      }
      address = resolved.address;
    }
    const tokens = (
      await getAddressTokens(address).catch(() => {
        throw new UserError(`No tokens for ${address}. Is it a stake address, a payment address or a $handle?`);
      })
    ).filter((token) => isListed(token.maName));
    const policyIds = [...new Set(tokens.map((token) => token.maPolicyId))].slice(0, MAX_COLLECTION_LOOKUPS);
    // the registry has the decimals of an amount and the picture of a token that has none of its own
    const [collectionInfos, registry] = await Promise.all([
      getCollectionInfos(policyIds),
      IS_MAINNET ? getRegistryEntries(tokens.filter((token) => !token.image || token.quantity > 1).map(registrySubject)) : {},
    ]);
    return { address, tokens, collections: Object.fromEntries(collectionInfos), registry };
  });
}
