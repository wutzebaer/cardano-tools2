import type { Metadata } from "next";
import { PageHeader } from "@components/ui";
import MintForm from "./MintForm";

export const metadata: Metadata = {
  title: "Mint Cardano NFTs and tokens",
  description: "Mint CIP-68 NFTs and fungible tokens on Cardano from your own wallet, with royalties, IPFS upload and many tokens per transaction, or sell an NFT drop. No account, no service fee.",
  alternates: { canonical: "/mint" },
};

export default function Page() {
  return (
    <>
      <PageHeader title="Mint" art="mint">
        Mint CIP-68 NFTs and fungible tokens from your wallet, or sell NFTs as a drop that mints each one when it is bought
      </PageHeader>
      <MintForm />
    </>
  );
}
