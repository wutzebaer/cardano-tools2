import type { Metadata } from "next";
import { PageHeader } from "@components/ui";
import PolicyLookup from "./PolicyLookup";

export const metadata: Metadata = {
  title: "Get your Cardano NFT collection verified",
  description: "Step by step to a verified NFT collection on Wayup or a verified token on Minswap, with every answer ready to copy, and a check of what the chain and the marketplaces know about your policy. Free, no account.",
  alternates: { canonical: "/collection" },
};

export default function Page() {
  return (
    <>
      <PageHeader title="Get verified" art="verify">
        Where your NFT collection or token stands on the chain and on the marketplaces, and the way to its verified badge, step by step with every answer ready to copy
      </PageHeader>
      <PolicyLookup />
    </>
  );
}
