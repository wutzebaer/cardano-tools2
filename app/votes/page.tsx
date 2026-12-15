import { Loading, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import { Suspense } from "react";
import CheckForm from "@/app/check/CheckForm";
import Governance from "./Governance";

export const metadata: Metadata = {
  alternates: { canonical: "/votes" },
  title: "Cardano governance",
  description: "What Cardano is voting on right now and what was decided lately, in plain words, and how your representative and your stake pool voted.",
};

// rendered per request: at build time there is no chain data API, and the failure would be served as the page
export const dynamic = "force-dynamic";

const INTRO ="ADA holders decide how Cardano develops: proposals are put to a vote, and representatives (DReps), stake pools and a constitutional committee decide on them.";

export default function Page() {
  return (
    <>
      <PageHeader title="Governance" art="governance">
        What Cardano is voting on, what was decided lately, and how your representative and your pool voted
      </PageHeader>
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-base-content/65">{INTRO} Enter an address to see how its representative and its pool voted.</p>
          <CheckForm base="/votes" submitLabel="Show votes" />
        </div>
        <Suspense fallback={<Loading>Loading proposals</Loading>}>
          <Governance />
        </Suspense>
      </div>
    </>
  );
}
