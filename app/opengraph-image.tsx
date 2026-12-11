import { OG_SIZE, ogCard, ogOptions, OgText } from "@components/ogCard";
import { ImageResponse } from "next/og";

export const alt = "Cardano Tools: free toolbox for your Cardano wallet";
export const size = OG_SIZE;
export const contentType = "image/png";

/** Preview image of every page that has none of its own, for links shared on X, Telegram or Discord. */
export default async function Image() {
  return new ImageResponse(
    await ogCard({
      kicker: "Free · non-custodial · open source",
      title: "The toolbox for your Cardano wallet.",
      titleSize: 82,
      children: <OgText>Staking check, rewards report for taxes, governance, mint and burn NFTs and tokens.</OgText>,
      link: "cardano-tools.io",
      footer: "No account, no service fee",
    }),
    await ogOptions()
  );
}
