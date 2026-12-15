"use server";

import { Answer, answer, UserError } from "@cardano/answer";
import { chainApiUrl, chainFetch } from "@cardano/chain";
import { paths } from "@cardano/dbsync.schema";
import { isAssetNameHex, isPathPart, isPolicyId, isPoolId, isStakeAddress } from "@cardano/validation";
import createClient from "openapi-fetch";

/**
 * Every export of this module can be called from a browser with any text. A value that goes into the path of a
 * request is therefore checked here, for all of them at once: a ".." would otherwise reach another endpoint of the API.
 */
function checkedPath(pathname: string, pathParams: Record<string, unknown>) {
  return pathname.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const value = pathParams[name];
    if (!isPathPart(value)) throw new Error("Not a valid address or id");
    return encodeURIComponent(String(value));
  });
}

const client = createClient<paths>({ baseUrl: chainApiUrl(), pathSerializer: checkedPath });

async function handleRequest<T>(request: Promise<{ data?: T; error?: unknown }>): Promise<T> {
  const response = await request;
  if (response.error) {
    throw response.error;
  }
  return response.data!;
}

/**
 * Whether a stake key is registered, which decides the certificate a delegation needs. A failure of the API is
 * answered as one: taking it for "not registered" would build a transaction the chain refuses.
 */
export async function isStakeRegistered(stakeAddress: string): Promise<Answer<boolean>> {
  return answer(async () => {
    if (!isStakeAddress(stakeAddress)) throw new UserError("Your wallet reports no stake address");
    const response = await chainFetch(`/${stakeAddress}/stakeCheck`, { cache: "no-store", signal: AbortSignal.timeout(15_000) }).catch(() => null);
    if (!response?.ok) throw new UserError("The chain data could not be read, so it is not known whether your stake key is registered. Nothing was submitted. Please try again in a moment.");
    // the API answers an address the chain has never seen with an empty body
    const text = await response.text();
    return text ? JSON.parse(text)?.registered === true : false;
  });
}

/**
 * Ids of the pools a stake address is an owner of, whose pledge its ADA are. Only a hint for filling in a form:
 * without an answer it is nobody's pool.
 */
export async function getOwnedPools(stakeAddress: string): Promise<string[]> {
  if (!isStakeAddress(stakeAddress)) return [];
  const response = await chainFetch(`/${stakeAddress}/ownedPools`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!response?.ok) return [];
  const pools = (await response.json().catch(() => null)) as unknown;
  return Array.isArray(pools) ? pools.filter((pool): pool is string => typeof pool === "string") : [];
}

/** Stake addresses of the owners of a pool, whose ADA are its pledge. Empty when the API cannot tell. */
export async function getPoolOwners(poolHash: string): Promise<string[]> {
  if (!isPoolId(poolHash)) return [];
  const response = await chainFetch(`/pool/${poolHash}/owners`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!response?.ok) return [];
  const owners = (await response.json().catch(() => null)) as unknown;
  return Array.isArray(owners) ? owners.filter((owner): owner is string => typeof owner === "string") : [];
}

/** A filter that arrives percent-encoded, as it is, and as it is if it is not properly encoded. */
function decoded(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

export async function getTokenFeed(beforeMintid?: number, afterMintid?: number) {
  return handleRequest(
    client.GET("/tokenFeed", {
      params: { query: { beforeMintid, afterMintid } },
      next: { revalidate: 10 },
    })
  );
}

export async function getTokenSearch(filter: string, after?: string) {
  return handleRequest(
    client.GET("/tokenSearch", {
      // written into the address by the client, encoded: a filter cannot add a parameter of its own
      params: { query: { filter: decoded(filter), after } },
      next: { revalidate: 10 },
    })
  );
}

export async function getTokenDetailsByFingerprint(fingerprint: string) {
  return handleRequest(
    client.GET("/token/{fingerprint}/", {
      params: {
        path: {
          fingerprint: fingerprint,
        },
      },
      next: { revalidate: 10 },
    })
  );
}

export async function getMints(stakeAddress: string) {
  return handleRequest(
    client.GET("/{stakeAddress}/mints", {
      params: { path: { stakeAddress } },
    })
  );
}

export async function getTokenDetails(policyId: string, assetName: string) {
  return handleRequest(
    client.GET("/token/{policyId}/{assetName}", {
      params: { path: { policyId, assetName } },
    })
  );
}

/** The CIP-27 royalties of a policy, or null if it defines none (the API answers with an empty body then). */
export async function getPolicyRoyalties(policyId: string) {
  try {
    const royalties = await handleRequest(
      client.GET("/policy/{policyId}/royalties", {
        params: { path: { policyId } },
        next: { revalidate: 60 },
      })
    );
    return royalties?.rate ? royalties : null;
  } catch {
    return null;
  }
}

interface TokenHolder {
  /** Stake address of the holder, or the address itself where it has no stake part, as that of a contract */
  address: string;
  /** How much of the token, 0 where the API does not know it per token */
  quantity: number;
}

/**
 * Who holds a token, the largest holders first, as the API read it within the last hour. Empty where nobody does or
 * the answer is missing. The token without an asset name cannot be asked for.
 */
export async function getTokenHolders(policyId: string, assetName: string): Promise<TokenHolder[]> {
  try {
    if (!isPolicyId(policyId) || !isAssetNameHex(assetName)) return [];
    const response = await chainFetch(`/token/${policyId}/${assetName}/holders`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(10_000) });
    const holders = response.ok ? await response.json() : [];
    return Array.isArray(holders) ? holders.filter((holder) => typeof holder?.address === "string" && typeof holder?.quantity === "number") : [];
  } catch {
    return [];
  }
}

/** What the owner of a policy registered about its collection on chain (CIP-88), or null. Nobody checked any of it. */
export async function getPolicyCollection(policyId: string): Promise<{ name: string; description?: string; image?: string } | null> {
  try {
    if (!isPolicyId(policyId)) return null;
    const response = await chainFetch(`/policy/${policyId}/collection`, { next: { revalidate: 60 } });
    // the API answers with an empty body if there is none
    const collection = response.ok ? JSON.parse((await response.text()) || "null") : null;
    if (typeof collection?.name !== "string" || !collection.name.trim()) return null;
    return {
      name: collection.name.trim(),
      description: typeof collection.description === "string" && collection.description.trim() ? collection.description.trim().slice(0, 1000) : undefined,
      // only from IPFS: any other address would let the owner of a policy see who looks at its collection
      image: typeof collection.image === "string" && /^ipfs:\/\/[A-Za-z0-9]{40,100}$/.test(collection.image) ? collection.image : undefined,
    };
  } catch {
    return null;
  }
}

export async function getAddressTokens(address: string) {
  return handleRequest(
    client.GET("/{address}/token", {
      params: { path: { address } },
    })
  );
}

export async function getStatement(address: string) {
  return handleRequest(
    client.GET("/{address}/statement", {
      params: { path: { address } },
    })
  );
}

export async function getPoolList() {
  return handleRequest(client.GET("/poolList", { next: { revalidate: 3600 } }));
}

export async function getEpochStake(poolHash: string, epoch: number) {
  return handleRequest(
    client.GET("/epochStake/{poolHash}/{epoch}", {
      params: { path: { poolHash, epoch } },
    })
  );
}

export async function getReturnAddresses(stakeAddresses: string[]) {
  return handleRequest(client.POST("/returnAddresses", { body: stakeAddresses }));
}

/** One handle per stake address, stake addresses without a handle are omitted. */
export async function getStakeHandles(stakeAddresses: string[]) {
  return handleRequest(client.POST("/handles", { body: stakeAddresses, next: { revalidate: 60 } }));
}

/** All ADA Handles of a stake address */
export async function getStakeHandleList(stakeAddress: string) {
  return handleRequest(client.GET("/{stakeAddress}/handles", { params: { path: { stakeAddress } }, next: { revalidate: 3600 } }));
}

export async function isTransactionConfirmed(txId: string) {
  return handleRequest(
    client.GET("/transaction/{txId}/confirmed", {
      params: { path: { txId } },
      cache: "no-store",
    })
  );
}

/** The metadata values of a transaction as a JSON array, without their labels. Empty for a transaction without metadata. */
export async function getTransactionMetadata(txId: string) {
  return handleRequest(
    client.GET("/transaction/{txId}/metadata", {
      params: { path: { txId } },
      parseAs: "text",
      cache: "no-store",
    })
  );
}

/** What the first transaction that paid to a script put there, spent or not: one row for the ADA of an output and one per token. */
export async function getScriptFirstOutputs(scriptHash: string) {
  return handleRequest(
    client.GET("/script/{scriptHash}/firstOutputs", {
      params: { path: { scriptHash } },
    })
  );
}

export async function getUtxos(address: string) {
  return handleRequest(
    client.GET("/{address}/utxos", {
      params: { path: { address } },
      cache: "no-store",
    })
  );
}

export async function getAddressByHandle(handle: string) {
  return handleRequest(
    client.GET("/handles/{handle}", {
      params: { path: { handle } },
    })
  );
}

/** The API answers an unknown address or pool with an empty body, which reads as nothing here. */
async function optional<T>(request: Promise<{ data?: T; error?: unknown }>): Promise<T | null> {
  try {
    const data = await handleRequest(request);
    return data && typeof data === "object" ? data : null;
  } catch {
    return null;
  }
}

/** Stake address of a payment address, null if it has none or is unknown. */
export async function getStakeAddress(address: string) {
  return (await optional(client.GET("/{address}/stakeAddress", { params: { path: { address } } })))?.address ?? null;
}

/** The staking rewards of a stake address in each of the last 12 epochs, oldest first; null if the API cannot tell. */
export async function getRecentRewards(stakeAddress: string) {
  return optional(client.GET("/{stakeAddress}/recentRewards", { params: { path: { stakeAddress } }, next: { revalidate: 300 } }));
}

/** Registration, pool, DRep and withdrawable rewards of a stake address, null if the chain does not know it. */
export async function getStakeCheck(stakeAddress: string) {
  return optional(client.GET("/{stakeAddress}/stakeCheck", { params: { path: { stakeAddress } }, cache: "no-store" }));
}

export async function getPoolCheck(poolHash: string) {
  return optional(client.GET("/pool/{poolHash}/check", { params: { path: { poolHash } }, next: { revalidate: 300 } }));
}

/** The latest block a pool made, null if it never made one or the API cannot tell. */
export async function getPoolLatestBlock(poolHash: string) {
  return optional(client.GET("/pool/{poolHash}/latestBlock", { params: { path: { poolHash } }, next: { revalidate: 300 } }));
}

/** Blocks and returns of a pool over the last epochs. Slow for very large pools on the first call of an hour. */
export async function getPoolPerformance(poolHash: string) {
  return optional(client.GET("/pool/{poolHash}/performance", { params: { path: { poolHash } }, next: { revalidate: 3600 } }));
}

export async function getPoolEpoch(poolHash: string, epoch: number) {
  return optional(client.GET("/pool/{poolHash}/epoch/{epoch}", { params: { path: { poolHash, epoch } }, cache: "no-store" }));
}

/** Numbers around one epoch of a pool for the facts in its posts, null when the API cannot tell. */
export async function getPoolEpochFacts(poolHash: string, epoch: number) {
  return optional(client.GET("/pool/{poolHash}/epoch/{epoch}/facts", { params: { path: { poolHash, epoch } }, cache: "no-store" }));
}

export async function getPoolAlternatives() {
  try {
    return await handleRequest(client.GET("/poolAlternatives", { next: { revalidate: 3600 } }));
  } catch {
    return [];
  }
}

/** Open and recently closed governance actions, with the votes of a DRep and a pool on each if given. */
export async function getGovernance(drepId?: string | null, poolHash?: string | null) {
  return optional(
    client.GET("/governance", {
      params: { query: { drepId: drepId ?? undefined, poolHash: poolHash ?? undefined } },
      next: { revalidate: 300 },
    })
  );
}

/** The treasury of Cardano: its balance per epoch and everything that was paid out of it, newest first. */
export async function getTreasury() {
  return handleRequest(client.GET("/treasury", { next: { revalidate: 3600 } }));
}

/** Active DReps with name and the ADA delegated to them, the largest first. */
export async function getDreps() {
  try {
    return await handleRequest(client.GET("/dreps", { next: { revalidate: 3600 } }));
  } catch {
    return [];
  }
}
