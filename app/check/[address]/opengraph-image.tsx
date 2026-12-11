import { OG_SIZE, ogCard, ogOptions, OgText } from "@components/ogCard";
import { ImageResponse } from "next/og";
import { checkSummary } from "../summary";

export const alt = "Staking check on Cardano Tools";
export const size = OG_SIZE;
export const contentType = "image/png";

/** Preview image of a shared check: whose it is and the one line that sums it up. */
export default async function Image({ params }: { params: Promise<{ address: string }> }) {
  const { name, summary } = await checkSummary(decodeURIComponent((await params).address));
  return new ImageResponse(
    await ogCard({
      kicker: "Staking check",
      title: name,
      titleSize: name.length > 18 ? 68 : 88,
      children: <OgText>{summary}</OgText>,
      link: "cardano-tools.io/check",
      footer: "Pool · fees · voting rights · rewards",
    }),
    await ogOptions()
  );
}
