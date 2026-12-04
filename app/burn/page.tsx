import type { Metadata } from "next";
import { PageHeader } from "@components/ui";
import BurnTokens from "./BurnTokens";

export const metadata: Metadata = {
  title: "Burn Cardano tokens",
  description: "Burn NFTs and tokens of your own Cardano policies, including their CIP-68 reference NFT, as long as the policy is not locked.",
  alternates: { canonical: "/burn" },
};

export default function Page() {
  return (
    <>
      <PageHeader title="Burn" art="burn">Burn tokens of your own policies, as long as the policy is not locked</PageHeader>
      <BurnTokens />
    </>
  );
}
