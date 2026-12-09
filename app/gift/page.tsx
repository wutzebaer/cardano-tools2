import type { Metadata } from "next";
import GiftApp from "./GiftApp";

// shared, this page is almost always a gift link: the preview speaks to whoever gets it
const shareTitle = "A gift for you on Cardano";
const shareDescription = "Open the link and claim it to any Cardano wallet. No account, no signature.";

export const metadata: Metadata = {
  title: "Cardano gift link: send ADA as a link",
  description:
    "Put ADA, tokens or NFTs into a link and send it by chat, mail or on a card. Whoever opens it claims the gift to any wallet, no signature needed. Until then you can take it back.",
  alternates: { canonical: "/gift" },
  openGraph: { title: shareTitle, description: shareDescription },
  twitter: { card: "summary_large_image", title: shareTitle, description: shareDescription },
};

export default function Page() {
  return <GiftApp />;
}
