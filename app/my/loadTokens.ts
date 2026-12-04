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
  /** The ADA of the wallets with their rewards in lovelace, not known for an address without a stake key. */
  lovelace?: number;
  /** Some of the addresses have no stake key, their ADA are not in the sum. */
  lovelaceIncomplete: boolean;
  /** What one ADA costs. */
  adaPrice: { usd?: number; eur?: number };
};

/** As many addresses as the wallet statement takes. */
const MAX_ADDRESSES = 20;

/** The addresses in what was typed: separated by spaces, commas or line breaks. */
const typedAddresses = (input: string) => [...new Set(input.split(/[\s,;]+/).filter(Boolean))];

/**
 * Tokens held by the given stake addresses, payment addresses or `$handles`, several of them separated by spaces or
 * commas, with what they are worth where `withWorth` asks for it. An address with a stake key stands for its whole
 * wallet, so two addresses of one wallet count once.
 */
export async function loadAddressTokens(input: string, withWorth = false): Promise<Answer<AddressTokens>> {
  return answer(async () => {
    const typed = typedAddresses(input);
    if (typed.length > MAX_ADDRESSES) {
      throw new UserError(`At most ${MAX_ADDRESSES} addresses`);
    }
    const resolved = await Promise.all(
      typed.map(async (address) => {
        if (address.startsWith("$")) {
          const found = await getAddressByHandle(address.slice(1).toLowerCase()).catch(() => null);
          if (!found?.address) {
            throw new UserError(`The handle ${address} was not found`);
          }
          address = found.address;
        }
        return address.startsWith("stake") ? address : ((await getStakeAddress(address).catch(() => null)) ?? address);
      })
    );
    const addresses = [...new Set(resolved)];
    const held = await Promise.all(
      addresses.map((address) =>
        getAddressTokens(address).catch(() => {
          throw new UserError(`No tokens for ${address}. Is it a stake address, a payment address or a $handle?`);
        })
      )
    );
    // a token held at several of the addresses is one entry with the sum
    const byFingerprint = new Map<string, TokenListItem>();
    for (const token of held.flat()) {
      const known = byFingerprint.get(token.maFingerprint);
      byFingerprint.set(token.maFingerprint, known ? { ...known, quantity: known.quantity + token.quantity } : token);
    }
    const tokens = [...byFingerprint.values()].filter((token) => isListed(token.maName));
    const address = addresses[0] ?? "";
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
    const [prices, sold, checks, adaPrice] = await Promise.all([
      getTokenPrices([...registered, ...fungible]),
      getCollectionSalePrices([...new Set(single)].slice(0, MAX_COLLECTION_LOOKUPS)),
      Promise.all(addresses.map((address) => (address.startsWith("stake") ? getStakeCheck(address).catch(() => null) : null))),
      getAdaPrice(),
    ]);
    const decimals = Object.fromEntries(Object.entries(registry).map(([unit, entry]) => [unit, entry.decimals]));
    // the ADA and rewards of the stake keys; an address without one, or one the chain does not know, is left out
    const known = checks.filter((check) => check != null);
    const worth: WalletWorth = {
      values: estimateValues(tokens, prices, sold, decimals),
      lovelace: known.length > 0 ? known.reduce((sum, check) => sum + check.balance + check.rewardsAvailable, 0) : undefined,
      lovelaceIncomplete: known.length < addresses.length,
      adaPrice,
    };
    return { address, tokens, collections: Object.fromEntries(collectionInfos), registry, worth };
  });
}
