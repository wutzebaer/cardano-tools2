/**
 * DexHunter's verified tokens. Its public API lists every token it marks as verified; a token missing from the list is
 * not. Requests go through a form its team posted in its Discord (#open-ticket, May 2025), with a fee paid to its
 * $handle. Its old list on GitHub has taken no request since 2024. Imported by the tests: no path aliases.
 */

const VERIFIED_URL = "https://api-us.dexhunterv3.app/swap/tokens";

/** DexHunter's Discord, from its linktree. */
export const DEXHUNTER_DISCORD = "https://discord.gg/yBnTfnJEzv";
/** The request form, as linked in the Discord's #open-ticket. */
export const DEXHUNTER_FORM = "https://tally.so/r/wvLPoA";
export const DEXHUNTER_FEE_ADA = 150;
/** The form asks for the fee to this handle; its address is looked up when paying. */
export const DEXHUNTER_FEE_HANDLE = "dexhunter.show";
/** The choices of the form's category field. */
export const DEXHUNTER_CATEGORIES = ["AI Agent", "Memecoin", "DeFi", "Other"] as const;

/** Whether DexHunter lists the token as verified, by its policy and asset name in hex. Null when DexHunter does not answer in time. */
export async function isDexHunterVerified(assetId: string): Promise<boolean | null> {
  try {
    const response = await fetch(VERIFIED_URL, { next: { revalidate: 3_600 }, signal: AbortSignal.timeout(5_000) });
    if (!response.ok) return null;
    const tokens: unknown = await response.json();
    if (!Array.isArray(tokens)) return null;
    return tokens.some((token) => token?.token_id === assetId && token?.is_verified === true);
  } catch {
    return null;
  }
}

/** The X username the form asks for, from a link to the profile or a name with or without @. Empty if there is none. */
export function xUsername(link: string | undefined): string {
  const text = (link ?? "").trim();
  const fromLink = text.match(/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/@?([A-Za-z0-9_]{1,15})(?:[/?#].*)?$/i);
  if (fromLink) return fromLink[1];
  const name = text.replace(/^@/, "");
  return /^[A-Za-z0-9_]{1,15}$/.test(name) ? name : "";
}
