import type { Metadata } from "next";
import { getPoolList } from "@cardano/dbsync";
import { Loading, PageHeader } from "@components/ui";
import { Suspense } from "react";
import RewardsForm from "./RewardsForm";

export const dynamic = "force-dynamic";

async function Form() {
  // the ticker lookup is a convenience, the form also takes a pool id
  const pools = await getPoolList().catch(() => []);
  return <RewardsForm pools={pools} />;
}

export const metadata: Metadata = {
  title: "Reward your stake pool delegators",
  description: "Airdrop ADA and tokens from your wallet to the delegators of a Cardano stake pool, proportional to their stake, in as few transactions as possible.",
  alternates: { canonical: "/rewards" },
};

export default function Page() {
  return (
    <>
      <PageHeader title="Reward stakers" art="rewards">Distribute ADA and tokens from your wallet to the delegators of a pool, proportional to their stake</PageHeader>
      <Suspense fallback={<Loading>Loading pools</Loading>}>
        <Form />
      </Suspense>
    </>
  );
}
