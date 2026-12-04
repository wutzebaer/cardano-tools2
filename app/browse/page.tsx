import type { Metadata } from "next";
import BrowseTokens from "./BrowseTokens";
import { connection } from "next/server";

export const metadata: Metadata = {
  title: "Cardano token explorer",
  description: "The newest NFTs and tokens on Cardano as they are minted. Search by policy id, fingerprint or $handle and see whether a policy is locked.",
  alternates: { canonical: "/browse" },
};

export default async function Page() {
  // rendered per visit: a page prerendered during the build, where the API is not reachable,
  // would greet the first visitor after every release with "chain data is not available".
  // The feed itself stays cached for a few seconds by its request.
  await connection();
  return <BrowseTokens />;
}
