import { shortenId } from "@cardano/format";
import { loadHandles } from "@cardano/handles";
import { Loading, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AddressProps, inputOf } from "@/app/check/addressParam";
import CheckForm from "@/app/check/CheckForm";
import Governance from "../Governance";

export async function generateMetadata({ params }: AddressProps): Promise<Metadata> {
  const input = await inputOf(params);
  const handle = input.startsWith("$") ? input.slice(1).toLowerCase() : (await loadHandles([input]))[input];
  const name = handle ? `$${handle}` : shortenId(input, 8);
  return {
    title: `Governance votes for ${name}`,
    description: "How the representative and the stake pool of this Cardano address voted on the current governance proposals.",
    // pages of single addresses are for sharing, not for search engines
    robots: { index: false },
  };
}

export default async function Page({ params }: AddressProps) {
  const input = await inputOf(params);
  return (
    <>
      <PageHeader title="Governance" art="governance" compact>
        What Cardano is voting on and how the representative and the pool of an address voted
      </PageHeader>
      <div className="flex flex-col gap-4 sm:gap-8">
        <CheckForm initial={input} base="/votes" submitLabel="Show votes" />
        <Suspense key={input} fallback={<Loading>Loading votes</Loading>}>
          <Governance input={input} />
        </Suspense>
      </div>
    </>
  );
}
