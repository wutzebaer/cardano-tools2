import { Loading, Notice, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AddressProps, inputOf } from "../addressParam";
import CheckForm from "../CheckForm";
import CheckResult from "../CheckResult";
import { checkSummary, load } from "../summary";

export async function generateMetadata({ params }: AddressProps): Promise<Metadata> {
  const { name, summary } = await checkSummary(await inputOf(params));
  const title = `Staking check for ${name}`;
  return {
    title,
    description: summary,
    // results of single addresses are for sharing, not for search engines
    robots: { index: false },
    openGraph: { title, description: summary },
    twitter: { card: "summary_large_image", title, description: summary },
  };
}

async function Result({ input }: { input: string }) {
  const data = await load(input);
  return "error" in data ? <Notice tone="warning">{data.error}</Notice> : <CheckResult data={data} />;
}

export default async function Page({ params }: AddressProps) {
  const input = await inputOf(params);
  return (
    <>
      <PageHeader title="Staking check" art="check" compact>
        Pool, fees, voting rights and rewards of a Cardano address
      </PageHeader>
      <div className="flex flex-col gap-4 sm:gap-8">
        <CheckForm initial={input} />
        <Suspense key={input} fallback={<Loading>Checking the address</Loading>}>
          <Result input={input} />
        </Suspense>
      </div>
    </>
  );
}
