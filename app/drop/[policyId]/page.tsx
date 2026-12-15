import { getPolicyCollection } from "@cardano/dbsync";
import { toIpfsUrl } from "@cardano/ipfs";
import IpfsImage from "@components/IpfsImage";
import { PageHeader } from "@components/ui";
import { Suspense } from "react";
import DropView from "../DropView";

const INTRO = "Pick a token and buy it: it is minted for you in the same transaction";

export async function generateMetadata({ params }: { params: Promise<{ policyId: string }> }) {
  const { policyId } = await params;
  const collection = await getPolicyCollection(policyId);
  return { title: collection?.name ?? "NFT drop", description: collection?.description, alternates: { canonical: `/drop/${policyId}` } };
}

/** The heading of the drop, with what the seller registered about the collection: nobody checked it. */
async function Heading({ policyId }: { policyId: string }) {
  const collection = await getPolicyCollection(policyId);
  return (
      <div className="flex items-start gap-5">
        {collection?.image ? (
          <IpfsImage width="192" height="192" className="size-24 shrink-0 rounded-box object-cover" src={toIpfsUrl(collection.image)} alt={collection.name} unoptimized />
        ) : null}
        <div className="min-w-0 grow">
          <PageHeader title={collection?.name ?? "NFT drop"}>
            {collection?.description ? <span className="mb-1 block whitespace-pre-line text-base-content/80">{collection.description}</span> : null}
            {INTRO}
          </PageHeader>
        </div>
      </div>
  );
}

export default async function Page({ params }: { params: Promise<{ policyId: string }> }) {
  const { policyId } = await params;
  return (
    <>
      {/* the drop itself does not wait for the name of the collection */}
      <Suspense fallback={<PageHeader title="NFT drop">{INTRO}</PageHeader>}>
        <Heading policyId={policyId} />
      </Suspense>
      <DropView policyId={policyId} />
    </>
  );
}
