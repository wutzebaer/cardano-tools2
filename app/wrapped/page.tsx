import { PageHeader } from "@components/ui";
import type { Metadata } from "next";
import { Suspense } from "react";
import CheckForm from "../check/CheckForm";
import OfficialPolicy from "./OfficialPolicy";
import { wrappedYear } from "./wrappedLogic";

const year = wrappedYear();

export const metadata: Metadata = {
  title: `Cardano Wrapped ${year}`,
  description: `Your ${year} on Cardano in one picture: staking rewards and what they were worth, transactions, your pool, your vote and the title you earned. Free, no wallet needed.`,
  alternates: { canonical: "/wrapped" },
};

export default function Page() {
  return (
    <>
      <PageHeader title={`Cardano Wrapped ${year}`} art="wrapped">
        Your year on Cardano in one picture: rewards, transactions, your pool and your vote. Enter any address or $handle, nothing to connect.
      </PageHeader>
      <div className="flex flex-col gap-4">
        {/* as wide as the page, like the field of the staking check */}
        <CheckForm base="/wrapped" submitLabel="Show my year" />
        <p className="text-sm text-base-content/55">
          Only public chain data is used, and balances are left out, so the picture is safe to share.
        </p>
        <div className="max-w-2xl">
          <Suspense fallback={null}>
            <OfficialPolicy year={year} />
          </Suspense>
        </div>
      </div>
    </>
  );
}
