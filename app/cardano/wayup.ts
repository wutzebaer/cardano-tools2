import { getPolicyCollection } from "@cardano/dbsync";
import { IS_MAINNET } from "@cardano/network";

export type CollectionInfo = {
  name?: string | null;
  handle?: string | null;
  verified?: boolean;
  /** What the owner registered on chain about the collection (CIP-88). */
  about?: string;
  /** The picture the owner registered on chain, on IPFS. */
  picture?: string;
};

/** What is known about a collection: from the marketplace, and without a name there the one its owner registered on chain. */
export async function getCollectionInfo(policyId: string): Promise<CollectionInfo> {
  const [market, registered] = await Promise.all([marketCollectionInfo(policyId).catch((): CollectionInfo => ({})), getPolicyCollection(policyId)]);
  if (!registered) return market;
  return { ...market, name: market.name || registered.name, about: registered.description, picture: registered.image };
}

async function marketCollectionInfo(policyId: string): Promise<CollectionInfo> {
  return ((await marketCollection(policyId)) ?? {}) as CollectionInfo;
}

/** The collection as Wayup answers it, or null without an answer. Wayup knows every policy, with empty fields for the ones nobody set up. */
async function marketCollection(policyId: string): Promise<Record<string, unknown> | null> {
  // the marketplace only knows mainnet collections
  if (!IS_MAINNET) {
    return null;
  }
  const input = encodeURIComponent(JSON.stringify({ "0": { identifier: policyId } }));
  const response = await fetch(
    `https://prod.api.ada-anvil.app/marketplace/trpc/getCollection?batch=1&input=${input}`,
    // a marketplace that hangs must not hold the page: without its answer the page shows what the chain knows
    { next: { revalidate: 10 }, signal: AbortSignal.timeout(5_000) }
  );
  if (!response.ok) {
    return null;
  }
  const payload = await response.json();
  return payload?.[0]?.result?.data ?? null;
}

/** Where a collection stands on Wayup: what its page shows, and whether Wayup verified it. */
export type WayupCollection = {
  name?: string;
  description?: string;
  /** Links to the pictures Wayup keeps, set when the collection was verified */
  image?: string;
  banner?: string;
  socials: Record<string, string>;
  verified: boolean;
};

const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : undefined);

/** The collection on Wayup, or null when Wayup did not answer. */
export async function getWayupCollection(policyId: string): Promise<WayupCollection | null> {
  const data = await marketCollection(policyId).catch(() => null);
  if (!data) return null;
  const socials: Record<string, string> = {};
  if (data.socials && typeof data.socials === "object") {
    // a social without an https link is left out: the page links to each
    for (const [key, value] of Object.entries(data.socials)) {
      const link = text(value);
      if (link && /^https:\/\//.test(link)) socials[key] = link;
    }
  }
  return {
    name: text(data.name),
    description: text(data.description),
    image: text(data.image),
    banner: text(data.banner),
    socials,
    verified: data.verified === true,
  };
}

/** Wayup's Discord, from its X profile, and the channel in it where a ticket is opened. */
export const WAYUP_DISCORD_INVITE = "https://discord.gg/74pNJRyHj9";
export const WAYUP_TICKET_CHANNEL = "https://discord.com/channels/1221496297618411671/1221510131150356573";

export async function getCollectionInfos(policyIds: string[]): Promise<Map<string, CollectionInfo>> {
  const unique = [...new Set(policyIds)];
  const entries = await Promise.all(unique.map(async (id) => [id, await getCollectionInfo(id)] as const));
  return new Map(entries);
}
