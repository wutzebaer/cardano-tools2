"use client";

import { useBrowserFormat } from "@components/useBrowserFormat";
import { loadFeedPage, loadSearchPage, TokenPage } from "./loadTokens";
import CollectionCard from "./CollectionCard";
import { FeedEntry, groupFeed } from "./groupTokens";
import { formatCompact } from "@cardano/format";
import { RegistryListEntry, registrySubject } from "@cardano/tokenRegistry";
import TokenCard from "@components/TokenCard";
import { useEffect, useMemo, useRef, useState } from "react";

/** Fungible tokens are minted by the million, the badge stays short. */
const mintedBadge = (minted: number, registry?: RegistryListEntry) => `${formatCompact(minted / 10 ** (registry?.decimals ?? 0))} ${registry?.ticker ?? "tokens"}`;

export default function TokenGrid({ query, initial }: { query?: string; initial: TokenPage }) {
  useBrowserFormat();
  const [tokens, setTokens] = useState(initial.tokens);
  const [collections, setCollections] = useState(initial.collections);
  const [registry, setRegistry] = useState(initial.registry);
  const [cursor, setCursor] = useState(initial.cursor);
  const [hasMore, setHasMore] = useState(initial.hasMore);
  const [loading, setLoading] = useState(false);
  const loadingRef = useRef(false);
  const pollingRef = useRef(false);
  const newestMintIdRef = useRef(initial.newestMintId);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (query) {
      return;
    }
    const interval = setInterval(() => {
      const afterMintid = newestMintIdRef.current;
      if (afterMintid == null || pollingRef.current) {
        return;
      }
      pollingRef.current = true;
      loadFeedPage(undefined, afterMintid)
        .then((page) => {
          if (page.newestMintId != null) {
            newestMintIdRef.current = page.newestMintId;
          }
          if (page.tokens.length === 0) {
            return;
          }
          setTokens((prev) => {
            const seen = new Set(prev.map((token) => token.maMintId));
            return [...page.tokens.filter((token) => !seen.has(token.maMintId)), ...prev];
          });
          setCollections((prev) => ({ ...prev, ...page.collections }));
          setRegistry((prev) => ({ ...prev, ...page.registry }));
        })
        .finally(() => {
          pollingRef.current = false;
        });
    }, 10_000);
    return () => clearInterval(interval);
  }, [query]);

  useEffect(() => {
    if (!hasMore) {
      return;
    }
    const el = sentinelRef.current;
    if (!el) {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || loadingRef.current) {
          return;
        }
        loadingRef.current = true;
        setLoading(true);
        const request = query ? loadSearchPage(query, cursor as string | undefined) : loadFeedPage(cursor as number | undefined);
        request.then((page) => {
          setTokens((prev) => [...prev, ...page.tokens]);
          setCollections((prev) => ({ ...prev, ...page.collections }));
          setRegistry((prev) => ({ ...prev, ...page.registry }));
          setCursor(page.cursor);
          setHasMore(page.hasMore);
          loadingRef.current = false;
          setLoading(false);
        });
      },
      { rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, cursor, query]);

  // a search already shows one policy or one token, only the feed mixes collections
  const entries = useMemo((): FeedEntry[] => (query ? tokens.map((token) => ({ kind: "token", token })) : groupFeed(tokens)), [query, tokens]);

  if (tokens.length === 0 && !hasMore) {
    return <div className="surface px-6 py-16 text-center text-sm text-base-content/55">No tokens found.</div>;
  }

  return (
    <>
      {tokens.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-5">
          {entries.map((entry) => {
            if (entry.kind === "collection") {
              return <CollectionCard key={entry.policyId} policyId={entry.policyId} tokens={entry.tokens} collection={collections[entry.policyId]} />;
            }
            const registered = registry[registrySubject(entry.token)];
            return (
              <TokenCard
                key={`${entry.token.maFingerprint}-${entry.token.maMintId}`}
                item={entry.token}
                collection={collections[entry.token.maPolicyId]}
                registry={registered}
                badge={entry.minted != null ? mintedBadge(entry.minted, registered) : undefined}
              />
            );
          })}
        </div>
      ) : null}
      {hasMore ? <div ref={sentinelRef} className="flex justify-center py-8">{loading ? <span className="loading loading-spinner loading-md text-primary" /> : null}</div> : null}
    </>
  );
}
