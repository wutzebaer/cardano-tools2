import SearchInput from "./SearchInput";
import TokenGrid from "./TokenGrid";
import { loadFeedPage, loadSearchPage } from "./loadTokens";
import { Loading, Notice, PageHeader } from "@components/ui";
import { Suspense } from "react";

async function Tokens({ query }: { query?: string }) {
  // without the API the page still renders, so a build or a visit does not fail with it
  const initial = await (query ? loadSearchPage(query) : loadFeedPage()).catch(() => null);
  return initial ? <TokenGrid key={query ?? "feed"} query={query} initial={initial} /> : <Notice tone="warning">Chain data is not available at the moment. Please try again in a few minutes.</Notice>;
}

/** Heading and search are sent at once, the tokens follow when the API has answered: a slow API never holds the page up. */
export default function BrowseTokens({ query }: { query?: string }) {
  return (
    <>
      <PageHeader title="Browse" art="browse">
        The newest NFTs and tokens on Cardano as they are minted. Search by policy id, fingerprint or $handle and see whether a policy is locked.
      </PageHeader>
      <div className="mb-5 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <Suspense>
          <SearchInput />
        </Suspense>
        <p className="min-w-0 text-sm text-base-content/55">
          {query ? (
            <>
              Results for <span className="break-all font-mono text-base-content/80">{query}</span>
            </>
          ) : (
            "Latest tokens minted on Cardano"
          )}
        </p>
      </div>
      <Suspense key={query ?? "feed"} fallback={<Loading>Loading tokens</Loading>}>
        <Tokens query={query} />
      </Suspense>
    </>
  );
}
