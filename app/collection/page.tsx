import type { Metadata } from "next";
import { PageHeader } from "@components/ui";
import PolicyLookup from "./PolicyLookup";

export const metadata: Metadata = {
  title: "Get your Cardano NFT collection verified",
  description: "Step by step to a verified collection on Wayup, with every answer ready to copy, and a check of what the chain and the marketplace know about your policy. Free, no account.",
  alternates: { canonical: "/collection" },
};

export default function Page() {
  return (
    <>
      <PageHeader title="Get verified" art="verify">
        Where your collection stands on the chain and on the marketplace, and the way to its verified badge, step by step with every answer ready to copy
      </PageHeader>
      <PolicyLookup />
    </>
  );
}
