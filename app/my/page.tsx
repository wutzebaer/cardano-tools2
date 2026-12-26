import type { Metadata } from "next";
import { PageHeader } from "@components/ui";
import { Suspense } from "react";
import MyTokens from "./MyTokens";

const metadata: Metadata = {
  title: "Cardano wallet viewer",
  description: "The ADA, NFTs and tokens of your Cardano wallet or of any address, and what they are worth. Send ADA and tokens to an address or an ADA Handle.",
};

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ address?: string | string[] }> }): Promise<Metadata> {
  // the wallets of single addresses are for sharing, not for search engines
  if ((await searchParams).address) return { ...metadata, robots: { index: false } };
  return { ...metadata, alternates: { canonical: "/my" } };
}

export default function Page() {
  return (
    <>
      <PageHeader title="My wallet" art="tokens">The ADA and tokens of your wallet or of any addresses, and what they are worth. Send them to an address or a $handle</PageHeader>
      <Suspense>
        <MyTokens />
      </Suspense>
    </>
  );
}
