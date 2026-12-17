import { getTokenDetailsByFingerprint } from "@cardano/dbsync";
import { shortenId } from "@cardano/format";
import { assetNameText } from "@cardano/readableName";
import { parseMetadata } from "@cardano/tokenMetadata";
import TokenDetail from "@components/TokenDetail";
import { Loading } from "@components/ui";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = { params: Promise<{ fingerprint: string }> };

/** A token's name from its own metadata, else from its asset name; the fingerprint where it has neither */
function tokenName(details: { metadata?: unknown; maPolicyId: string; maName: string }, fingerprint: string) {
  const metadata = parseMetadata(details.metadata, details.maPolicyId, details.maName);
  const name = typeof metadata.name === "string" ? metadata.name.trim() : "";
  // contracts name tokens by a hash, whose bytes read as gibberish: those get the fingerprint
  return name || assetNameText(details.maName)?.trim() || shortenId(fingerprint, 10);
}

/**
 * The token, null for a fingerprint that is not one or that the chain does not know (the API answers it with an
 * empty body), undefined when the API cannot be reached. Asked by the page and its metadata alike: the request is cached.
 */
async function loadToken(fingerprint: string) {
  if (!/^asset1[0-9a-z]{38}$/.test(fingerprint)) return null;
  return getTokenDetailsByFingerprint(fingerprint).then(
    (answer) => answer ?? null,
    () => undefined
  );
}

/** The title search engines show for the token */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { fingerprint } = await params;
  const details = await loadToken(fingerprint);
  if (details === null) notFound();
  const alternates = { canonical: `/browse/token/${fingerprint}` };
  if (!details) return { alternates };
  const name = tokenName(details, fingerprint);
  const kind = details.totalSupply === 1 ? "an NFT" : "a token";
  return {
    title: `${name}: Cardano token details and holders`,
    description: `${name} is ${kind} on Cardano (policy ${shortenId(details.maPolicyId, 8)}). See its metadata, image, supply, policy lock and current holders.`,
    alternates,
  };
}

// rendered per visit and sent in parts: the answers themselves are cached for a few seconds by their requests.
// An unknown token is answered with 404 before anything is sent; when the API cannot be reached the page is rendered as usual
async function page({ params }: Props) {
  const { fingerprint } = await params;
  if ((await loadToken(fingerprint)) === null) notFound();
  return (
    <Suspense key={fingerprint} fallback={<Loading>Loading token</Loading>}>
      <TokenDetail fingerprint={fingerprint} />
    </Suspense>
  );
}

export default page;
