import BrowseTokens from "@/app/browse/BrowseTokens";
import CollectionHeader from "@/app/browse/CollectionHeader";
import { isPolicyId } from "@cardano/validation";
import { getCollectionInfo } from "@cardano/wayup";
import type { Metadata } from "next";
import { Suspense } from "react";

// one page per typed query, with the title of the whole site: none of them belongs in search engines
export const metadata: Metadata = { title: "Token search", robots: { index: false } };

/** A search for a policy shows its tokens, so what is known about the collection goes on top. */
async function Collection({ policyId }: { policyId: string }) {
  const collection = await getCollectionInfo(policyId);
  return collection?.name ? <CollectionHeader policyId={policyId} collection={collection} /> : null;
}

// rendered per visit and sent in parts: the answers themselves are cached for a few seconds by their requests
export default async function SearchPage({ params }: { params: Promise<{ query?: string }> }) {
  const { query } = await params;
  const text = query ? decodeURIComponent(query) : query;
  return (
    <>
      {text && isPolicyId(text) ? (
        <Suspense key={text}>
          <Collection policyId={text} />
        </Suspense>
      ) : null}
      <BrowseTokens query={text} />
    </>
  );
}
