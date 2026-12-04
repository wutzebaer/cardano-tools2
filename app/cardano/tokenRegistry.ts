/**
 * The Cardano Token Registry (CIP-26): what the issuer of a token registered about it off-chain. Many fungible tokens
 * have their name, picture and decimals only there and nothing on-chain. Imported by the tests: no path aliases.
 */

const REGISTRY_URL = "https://tokens.cardano.org/metadata";

export interface RegistryEntry {
  name?: string;
  description?: string;
  ticker?: string;
  url?: string;
  decimals?: number;
  /** The picture as a data address, the registry has it as a PNG in base64. */
  logo?: string;
}

/** What the registry answers for a token, reduced to the values the site shows. Null when nothing of it is usable. */
export function parseRegistryEntry(answer: unknown): RegistryEntry | null {
  if (answer == null || typeof answer !== "object") {
    return null;
  }
  const value = (key: string) => (answer as Record<string, { value?: unknown } | undefined>)[key]?.value;
  const text = (key: string) => {
    const v = value(key);
    return typeof v === "string" && v.trim() ? v.trim() : undefined;
  };
  const decimals = value("decimals");
  const logo = text("logo");
  const url = text("url");
  const entry: RegistryEntry = {
    name: text("name"),
    description: text("description"),
    ticker: text("ticker"),
    // only a web address becomes a link
    url: url && /^https?:\/\//i.test(url) ? url : undefined,
    decimals: typeof decimals === "number" && Number.isInteger(decimals) && decimals >= 0 && decimals <= 19 ? decimals : undefined,
    logo: logo && /^[A-Za-z0-9+/=]+$/.test(logo) ? `data:image/png;base64,${logo}` : undefined,
  };
  return Object.values(entry).some((v) => v !== undefined) ? entry : null;
}

/** The entry of a token, kept for a day. Null when it has none or the registry does not answer in time. */
export async function getRegistryEntry(policyId: string, assetNameHex: string): Promise<RegistryEntry | null> {
  try {
    const response = await fetch(`${REGISTRY_URL}/${policyId}${assetNameHex}`, { next: { revalidate: 86_400 }, signal: AbortSignal.timeout(4_000) });
    // 204 without a body for a token that is not registered
    return response.status === 200 ? parseRegistryEntry(await response.json()) : null;
  } catch {
    return null;
  }
}

/** What a list shows of an entry. The picture is not part of it: /registry-logo serves it per token. */
export type RegistryListEntry = Pick<RegistryEntry, "name" | "ticker" | "decimals">;

/** The key of a token in the registry: its policy and its asset name, both in hex. */
export const registrySubject = (token: { maPolicyId: string; maName: string }) => `${token.maPolicyId}${token.maName}`;

/** The answer to a query for several tokens, by subject. Tokens the registry does not know are not in it. */
export function parseRegistryEntries(answer: unknown): Record<string, RegistryListEntry> {
  const subjects = (answer as { subjects?: unknown } | null)?.subjects;
  const entries: Record<string, RegistryListEntry> = {};
  for (const item of Array.isArray(subjects) ? subjects : []) {
    const subject = (item as { subject?: unknown } | null)?.subject;
    const entry = parseRegistryEntry(item);
    if (typeof subject === "string" && entry) {
      entries[subject] = { name: entry.name, ticker: entry.ticker, decimals: entry.decimals };
    }
  }
  return entries;
}

const QUERY_SIZE = 200;
const MAX_QUERIES = 3;
const KNOWN_FOR = 86_400_000;
const UNKNOWN_FOR = 3_600_000;
const MAX_REMEMBERED = 50_000;
/** What the registry said about a token, null for one it does not know. */
const remembered = new Map<string, { entry: RegistryListEntry | null; until: number }>();

/**
 * The entries of the given tokens, in few requests and without their pictures. Answers are remembered, a day for a
 * registered token and an hour for an unknown one. Tokens the registry does not answer for in time are left out.
 */
export async function getRegistryEntries(subjects: string[]): Promise<Record<string, RegistryListEntry>> {
  const now = Date.now();
  const wanted = [...new Set(subjects)];
  const open = wanted.filter((subject) => (remembered.get(subject)?.until ?? 0) < now).slice(0, QUERY_SIZE * MAX_QUERIES);
  const queries: string[][] = [];
  for (let i = 0; i < open.length; i += QUERY_SIZE) {
    queries.push(open.slice(i, i + QUERY_SIZE));
  }
  await Promise.all(
    queries.map(async (query) => {
      try {
        const response = await fetch(`${REGISTRY_URL}/query`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subjects: query, properties: ["name", "ticker", "decimals"] }),
          cache: "no-store",
          signal: AbortSignal.timeout(3_000),
        });
        if (!response.ok) {
          return;
        }
        const found = parseRegistryEntries(await response.json());
        if (remembered.size > MAX_REMEMBERED) {
          remembered.clear();
        }
        for (const subject of query) {
          const entry = found[subject] ?? null;
          remembered.set(subject, { entry, until: now + (entry ? KNOWN_FOR : UNKNOWN_FOR) });
        }
      } catch {
        // the lists do without the registry
      }
    })
  );
  const entries: Record<string, RegistryListEntry> = {};
  for (const subject of wanted) {
    const entry = remembered.get(subject)?.entry;
    if (entry) {
      entries[subject] = entry;
    }
  }
  return entries;
}
