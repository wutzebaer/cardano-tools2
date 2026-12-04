/** The guides, for their index page, the sitemap and the start page. Each one leads to the tool it explains. */
export const GUIDES = [
  {
    slug: "withdraw-staking-rewards",
    title: "Why you cannot withdraw your Cardano staking rewards",
    description: "Since 2025 Cardano only pays out staking rewards to wallets that chose a DRep. What that means, your three options and how to fix it in one transaction.",
  },
  {
    slug: "choose-stake-pool",
    title: "How to choose a Cardano stake pool",
    description: "Margin, fixed fee, size and warning signs: what decides how much of the staking rewards reaches you, and why a 0% margin is not the whole story.",
  },
  {
    slug: "staking-rewards-tax",
    title: "How to report Cardano staking rewards for taxes",
    description: "Which values you need for your tax return, where to get them for every epoch and how to export them as CSV, with Germany as an example.",
  },
  {
    slug: "mint-nft",
    title: "How to mint an NFT on Cardano without code",
    description: "Mint a CIP-68 NFT from your own wallet in a few minutes: policy, royalties, image on IPFS and what it costs.",
  },
] as const;

export type GuideSlug = (typeof GUIDES)[number]["slug"];

export function guide(slug: GuideSlug) {
  return GUIDES.find((item) => item.slug === slug)!;
}
