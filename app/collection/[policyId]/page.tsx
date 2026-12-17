import { getPolicyCollection, getPolicyRoyalties, getTokenSearch } from "@cardano/dbsync";
import { formatNumber } from "@cardano/format";
import { toIpfsUrl } from "@cardano/ipfs";
import { isPolicyId } from "@cardano/validation";
import { getWayupCollection, WayupCollection } from "@cardano/wayup";
import IpfsImage from "@components/IpfsImage";
import { ExternalLink, Loading, PageHeader } from "@components/ui";
import Row from "./Row";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import WayupSteps from "./WayupSteps";
import TokenListing, { DexHunterNote } from "./TokenListing";
import { cip67Label } from "@cardano/hex";

// one page per policy: none of them belongs in search engines
export const metadata: Metadata = {
  title: "Get your collection verified",
  robots: { index: false },
};

export default async function Page({ params }: { params: Promise<{ policyId: string }> }) {
  const { policyId } = await params;
  if (!isPolicyId(policyId)) notFound();
  return (
    <>
      <PageHeader title="Get verified" art="verify" compact>
        Where this collection stands, and what is left to do
      </PageHeader>
      <Suspense fallback={<Loading>Asking the chain and Wayup</Loading>}>
        <CollectionStatus policyId={policyId} />
      </Suspense>
    </>
  );
}

/** The tokens of the policy, as far as the first page of the search has them. */
async function policyTokens(policyId: string) {
  try {
    return (await getTokenSearch(policyId)).filter((token) => token.maPolicyId === policyId);
  } catch {
    return [];
  }
}

type PolicyToken = Awaited<ReturnType<typeof policyTokens>>[number];

/** A token traded as an amount: a CIP-68 fungible token, or one minted more than once that is no NFT and no reference or royalty token. */
function isFungible(token: PolicyToken) {
  const label = cip67Label(token.maName);
  if (label === 333) return true;
  if (label !== undefined || token.maName === "") return false;
  return token.quantity > 1;
}

/** At most this many fungible tokens of one policy get their own section: a policy rarely has more than one. */
const LISTED_FUNGIBLES = 3;

async function CollectionStatus({ policyId }: { policyId: string }) {
  const [registered, royalties, wayup, tokens] = await Promise.all([getPolicyCollection(policyId), getPolicyRoyalties(policyId), getWayupCollection(policyId), policyTokens(policyId)]);
  const fungibles = tokens.filter(isFungible);
  // a policy of fungible tokens only is no NFT collection: Wayup is not for it
  const collection = tokens.length === 0 || tokens.some((token) => !isFungible(token) && token.maName !== "");
  const token = tokens.find((token) => token.image) ?? tokens[0];

  const name = wayup?.name ?? registered?.name;
  const picture = registered?.image ?? token?.image;
  const rate = royalties ? Number(royalties.rate) : NaN;

  return (
    <div className="flex flex-col gap-5">
      {collection ? (
        <>
          <div className="surface flex items-center gap-4 p-5">
            {picture ? <IpfsImage width="64" height="64" className="size-16 shrink-0 rounded-field object-cover" src={toIpfsUrl(picture)} alt="" unoptimized /> : null}
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-white">{name ?? "Collection without a name"}</h2>
              <p className="break-all font-mono text-xs text-base-content/55">{policyId}</p>
              <Link className="link text-sm" href={`/browse/search/${policyId}`}>
                See its tokens
              </Link>
            </div>
          </div>

          <section className="surface flex flex-col gap-1 p-5">
            <h2 className="mb-2 font-semibold text-white">Checklist</h2>
            <WayupRow wayup={wayup} policyId={policyId} />
            <Row state={registered ? "done" : "open"} title="Name on chain (CIP-88)">
              {registered ? (
                <>Registered as &ldquo;{registered.name}&rdquo;. Wallets and explorers can read it without asking anybody.</>
              ) : royalties ? (
                <>Not registered. This policy already has its royalty token, so the name can no longer be added on this site. Wayup does not need it.</>
              ) : (
                <>
                  Not registered. Open{" "}
                  <Link className="link" href="/mint">
                    Mint &amp; drop
                  </Link>{" "}
                  with the wallet that made this policy, pick the policy and fill in the collection name with the royalties. Only possible while the policy is not locked.
                </>
              )}
            </Row>
            <Row state={royalties ? "done" : "optional"} title="Royalties (CIP-27)">
              {royalties ? (
                <>{Number.isFinite(rate) ? `${formatNumber(rate * 100)} %` : royalties.rate} of every sale, on marketplaces that follow CIP-27.</>
              ) : (
                <>None. Optional: without them sales pay nothing to the creator.</>
              )}
            </Row>
            {/* a token of the policy gets its own card below the long Wayup steps: the checklist points there */}
            {fungibles.slice(0, LISTED_FUNGIBLES).map((fungible) => (
              <Row key={fungible.maName} state="unknown" title={`Fungible token ${fungible.name ?? fungible.maName}`}>
                This policy also has a fungible token, with its own steps for wallets and Minswap.{" "}
                <a className="link" href={`#token-${fungible.maName}`}>
                  Go to the token
                </a>
              </Row>
            ))}
          </section>
        </>
      ) : null}

      {!collection || wayup?.verified ? null : (
        <WayupSteps
          policyId={policyId}
          name={name ?? ""}
          description={wayup?.description ?? registered?.description ?? ""}
          picture={picture ? toIpfsUrl(picture) : undefined}
          website={wayup?.socials.website ?? ""}
          x={wayup?.socials.twitter ?? ""}
          discord={wayup?.socials.discord ?? ""}
        />
      )}

      {fungibles.slice(0, LISTED_FUNGIBLES).map((fungible) => (
        <Suspense key={fungible.maName} fallback={<Loading>Asking Minswap&apos;s list</Loading>}>
          <TokenListing policyId={policyId} assetNameHex={fungible.maName} name={fungible.name} image={fungible.image} website={wayup?.socials.website} twitter={wayup?.socials.twitter} />
        </Suspense>
      ))}
      {fungibles.length > 0 ? <DexHunterNote /> : null}
    </div>
  );
}

function WayupRow({ wayup, policyId }: { wayup: WayupCollection | null; policyId: string }) {
  const link = (
    <ExternalLink className="link inline-flex items-center gap-1 whitespace-nowrap text-sm" href={`https://www.wayup.io/collection/${policyId}`}>
      Open on Wayup
    </ExternalLink>
  );
  if (!wayup) {
    return (
      <Row state="unknown" title="Verified on Wayup">
        Wayup did not answer. Try again in a minute.
      </Row>
    );
  }
  return (
    <Row state={wayup.verified ? "done" : "open"} title="Verified on Wayup">
      {wayup.verified ? <>Done: the collection has its badge, its name and pictures on Wayup. </> : <>Not yet. Follow the steps below, it takes a few minutes. </>}
      {link}
    </Row>
  );
}
