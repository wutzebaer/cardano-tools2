import type { Metadata } from "next";
import GiftApp from "./GiftApp";

export const metadata: Metadata = {
  title: "Cardano gift link: send ADA as a link",
  description:
    "Put ADA, tokens or NFTs into a link and send it by chat, mail or on a card. Whoever opens it claims the gift to any wallet, no signature needed. Until then you can take it back.",
  alternates: { canonical: "/gift" },
};

export default function Page() {
  return <GiftApp />;
}
