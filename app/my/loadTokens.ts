"use server";

import { Answer, answer, UserError } from "@cardano/answer";
import { getAddressByHandle, getAddressTokens, getStakeAddress, getStakeCheck } from "@cardano/dbsync";
import { IS_MAINNET } from "@cardano/network";
import { getRegistryEntries, RegistryListEntry, registrySubject } from "@cardano/tokenRegistry";
import { estimateValues, getAdaPrice, getCollectionSalePrices, getTokenPrices, TokenValue } from "@cardano/tokenValue";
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
  /** What the wallet is worth, when it was asked for. */
  worth?: WalletWorth;
};

export type WalletWorth = {
  /** The estimated value of the tokens that have one, by fingerprint. */
  values: Record<string, TokenValue>;
  /** The ADA of the wallet with its rewards in lovelace, not known for an address without a stake key. */
  lovelace?: number;
  /** What one ADA costs. */
  adaPrice: { usd?: number; eur?: number };
};

/** ADA and rewards of the stake key behind an address. */
async function walletLovelace(address: string) {
  const stakeAddress = address.startsWith("stake") ? address : await getStakeAddress(address).catch(() => null);
  const check = stakeAddress ? await getStakeCheck(stakeAddress).catch(() => null) : null;
  return check ? check.balance + check.rewardsAvailable : undefined;
}

/** Tokens held by a stake address, payment address or `$handle`, with what they are worth where `withWorth` asks for it. */
export async function loadAddressTokens(input: string, withWorth = false): Promise<Answer<AddressTokens>> {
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
      IS_MAINNET ? getRegistryEntries(tokens.filter((token) => !token.image || token.quantity > 1).map(registrySubject)) : ({} as Record<string, RegistryListEntry>),
    ]);
    if (!withWorth || !IS_MAINNET) {
      return { address, tokens, collections: Object.fromEntries(collectionInfos), registry };
    }
    // a price for what looks fungible, the registered tokens first; the last sales for the policies of single tokens
    const fungible = tokens.filter((token) => token.quantity > 1 || registry[registrySubject(token)]).map(registrySubject);
    const registered = fungible.filter((unit) => registry[unit]);
    const single = tokens.filter((token) => token.quantity === 1).map((token) => token.maPolicyId);
    const [prices, sold, lovelace, adaPrice] = await Promise.all([
      getTokenPrices([...registered, ...fungible]),
      getCollectionSalePrices([...new Set(single)].slice(0, MAX_COLLECTION_LOOKUPS)),
      walletLovelace(address),
      getAdaPrice(),
    ]);
    const decimals = Object.fromEntries(Object.entries(registry).map(([unit, entry]) => [unit, entry.decimals]));
    const worth: WalletWorth = { values: estimateValues(tokens, prices, sold, decimals), lovelace, adaPrice };
    return { address, tokens, collections: Object.fromEntries(collectionInfos), registry, worth };
  });
}
