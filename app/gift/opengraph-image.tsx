import { OG, OG_SIZE, ogCard, ogOptions, OgText } from "@components/ogCard";
import { ImageResponse } from "next/og";

export const alt = "A gift for you on Cardano: open the link to claim it to any wallet";
export const size = OG_SIZE;
export const contentType = "image/png";

/**
 * Preview image of a shared gift link. The amount is not in it: it lies after the `#` of the link, which no server
 * ever sees, so the picture is the same for every gift.
 */
export default async function Image() {
  return new ImageResponse(
    await ogCard({
      kicker: "Cardano gift link",
      title: "A gift for you.",
      titleSize: 96,
      children: <OgText>Open the link and claim it to any Cardano wallet.</OgText>,
      aside: (
        <svg width="300" height="300" viewBox="0 0 24 24" fill="none" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
          <path
            d="M21 11.25v8.25a1.5 1.5 0 0 1-1.5 1.5H5.25a1.5 1.5 0 0 1-1.5-1.5v-8.25m-.375 0h18c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125h-18c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z"
            stroke={OG.cyan}
            fill="rgba(34, 211, 238, 0.08)"
          />
          {/* the ribbon in white */}
          <path d="M12 4.875A2.625 2.625 0 1 0 9.375 7.5H12m0-2.625V7.5m0-2.625A2.625 2.625 0 1 1 14.625 7.5H12m0 0V21" stroke="#ffffff" />
        </svg>
      ),
      link: "cardano-tools.io/gift",
      footer: "No account · no signature",
    }),
    await ogOptions()
  );
}
