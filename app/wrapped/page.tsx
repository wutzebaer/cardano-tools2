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
      <PageHeader title={`Cardano Wrapped ${year}`} art="rewards">
        Your year on Cardano in one picture: rewards, transactions, your pool and your vote. Enter any address or $handle, nothing to connect.
      </PageHeader>
      <div className="flex max-w-2xl flex-col gap-4">
        <CheckForm base="/wrapped" submitLabel="Show my year" />
        <p className="text-sm text-base-content/55">
          Only public chain data is used, and balances are left out, so the picture is safe to share.
        </p>
        <Suspense fallback={null}>
          <OfficialPolicy year={year} />
        </Suspense>
      </div>
    </>
  );
}
