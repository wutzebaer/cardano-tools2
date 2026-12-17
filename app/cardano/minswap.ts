/**
 * Minswap's list of verified tokens: one YAML file per token in the repository minswap/minswap-tokens, added by a pull
 * request, with a one-time fee paid on chain beforehand. The rules are in the README of the repository. Imported by the
 * tests: no path aliases in here.
 */

export const MINSWAP_REPO = "https://github.com/minswap/minswap-tokens";
const TOKENS_PATH = "src/tokens";

/** The fee and where it goes, as the README of the repository names them. */
export const MINSWAP_FEE_ADA = 100;
export const MINSWAP_FEE_ADDRESS = "addr1q85g6fkwzr2cf984qdmntqthl3yxnw4pst4mpgeyygdlnehqlcgwvr6c9vmajz96vnmmset3earqt5wl0keg0kw60eysdgwnej";

/** The categories the README allows, in its order. */
export const MINSWAP_CATEGORIES = [
  "DeFi",
  "RealFi",
  "GameFi",
  "Meme",
  "Bridge",
  "Metaverse",
  "Wallet",
  "NFT",
  "Oracle",
  "AI",
  "Launchpad",
  "DAO",
  "Stablecoin",
  "Social",
  "Media",
  "Risk Ratings",
  "Index Vaults",
  "DePIN",
  "Other",
] as const;

/** The links the README allows, with what the page calls them. */
export const MINSWAP_SOCIALS = [
  ["website", "Website"],
  ["twitter", "X (Twitter)"],
  ["discord", "Discord"],
  ["telegram", "Telegram"],
] as const;

export type MinswapSocial = (typeof MINSWAP_SOCIALS)[number][0];

export interface MinswapEntry {
  project: string;
  categories: string[];
  decimals: number;
  socialLinks: Partial<Record<MinswapSocial, string>>;
}

/** A text as YAML takes it in double quotes: the escapes of JSON are valid there too. */
const quoted = (value: string) => JSON.stringify(value);

/** The file of a token for the repository. Only https links go in: the README asks for them. */
export function minswapYaml(entry: MinswapEntry): string {
  const lines = [`project: ${quoted(entry.project.trim())}`, "categories:"];
  for (const category of entry.categories) lines.push(`  - ${quoted(category)}`);
  lines.push(`decimals: ${entry.decimals}`);
  const socials = MINSWAP_SOCIALS.map(([key]) => [key, entry.socialLinks[key]?.trim()] as const).filter(([, link]) => link && /^https:\/\/\S+$/.test(link));
  if (socials.length > 0) {
    lines.push("socialLinks:");
    for (const [key, link] of socials) lines.push(`  ${key}: ${quoted(link!)}`);
  }
  lines.push("verified: true");
  return `${lines.join("\n")}\n`;
}

/** Why the file cannot be made yet, one reason per missing piece. */
export function minswapEntryErrors(entry: MinswapEntry): string[] {
  const errors: string[] = [];
  if (!entry.project.trim()) errors.push("the project name");
  if (entry.categories.length === 0) errors.push("at least one category");
  const links = Object.values(entry.socialLinks).filter((link) => link?.trim());
  if (links.some((link) => !/^https:\/\/\S+$/.test(link!.trim()))) errors.push("links that start with https://");
  return errors;
}

/** The message the fee carries: the last four characters of the policy ID and the ticker, as the README asks. */
export const minswapFeeMessage = (policyId: string, ticker: string) => `Verify ${policyId.slice(-4)} ${ticker.trim()}`;

/** The id of a token: its policy and its asset name in hex. It is the name of its file. */
export const assetId = (policyId: string, assetNameHex: string) => `${policyId}${assetNameHex}`;

/** GitHub's page that creates the file, with its name and content filled in. Who cannot write to the repository gets a fork made for the pull request. */
export function minswapNewFileUrl(id: string, yaml: string) {
  // spaces as %20: a "+" would stay a plus in the file if GitHub read the value literally
  return `${MINSWAP_REPO}/new/main/${TOKENS_PATH}?filename=${encodeURIComponent(`${id}.yaml`)}&value=${encodeURIComponent(yaml)}`;
}

/** Title and text of the pull request. */
export function minswapPullRequest(ticker: string, project: string, feeTxHash: string) {
  return {
    title: `Verify ${ticker.trim() || project.trim()}`,
    body: `Verification of ${project.trim()}${ticker.trim() ? ` (${ticker.trim()})` : ""}.\n\nFee transaction: ${feeTxHash.trim()}`,
  };
}

export type MinswapListing = "verified" | "unverified" | "missing";

/** Whether the file of a token is in the repository, and whether it says verified. Null when GitHub does not answer. */
export async function getMinswapListing(id: string): Promise<MinswapListing | null> {
  try {
    const response = await fetch(`https://raw.githubusercontent.com/minswap/minswap-tokens/main/${TOKENS_PATH}/${id}.yaml`, { next: { revalidate: 300 }, signal: AbortSignal.timeout(5_000) } as RequestInit);
    if (response.status === 404) return "missing";
    if (!response.ok) return null;
    return /^verified:\s*false\b/m.test(await response.text()) ? "unverified" : "verified";
  } catch {
    return null;
  }
}
