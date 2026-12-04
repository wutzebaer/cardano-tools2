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
