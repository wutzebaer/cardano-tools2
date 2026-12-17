"use server";

import { getTokenDetails } from "@cardano/dbsync";
import { IS_MAINNET } from "@cardano/network";
import { metadataDecimals, parseMetadata } from "@cardano/tokenMetadata";
import { getRegistryEntry } from "@cardano/tokenRegistry";
import { isAssetNameHex, isPolicyId } from "@cardano/validation";

export interface TokenUnits {
  /** How many digits of the amount on chain are decimals */
  decimals: number;
  /** The short name an amount is followed by, where the token has one */
  ticker?: string;
}

/** In which unit a token is counted: what its own metadata says, otherwise what the token registry knows. */
export async function loadTokenUnits(policyId: string, name: string): Promise<TokenUnits> {
  if (!isPolicyId(policyId) || (name !== "" && !isAssetNameHex(name))) return { decimals: 0 };
  const [details, registry] = await Promise.all([
    getTokenDetails(policyId, name).catch(() => null),
    IS_MAINNET ? getRegistryEntry(policyId, name) : null,
  ]);
  const metadata = details ? parseMetadata(details.metadata, policyId, name) : {};
  const decimals = metadata.decimals == null ? (registry?.decimals ?? 0) : metadataDecimals(metadata);
  return { decimals: Number.isInteger(decimals) && decimals >= 0 && decimals <= 19 ? decimals : 0, ticker: registry?.ticker };
}
