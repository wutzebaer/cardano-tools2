import { PageHeader } from "@components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { GUIDES } from "./guides";

export const metadata: Metadata = {
  title: "Cardano guides",
  description: "Short answers to common Cardano questions: withdrawing staking rewards, staking rewards and taxes, minting an NFT without code.",
  alternates: { canonical: "/guides" },
};

export default function Page() {
  return (
    <>
      <PageHeader title="Guides" art="guides">Short answers to common Cardano questions, each with the tool that does it</PageHeader>
      <div className="grid gap-3 md:grid-cols-2">
        {GUIDES.map((item) => (
          <Link key={item.slug} href={`/guides/${item.slug}`} className="surface group flex flex-col gap-2 p-5 transition-colors hover:border-primary/60">
            <h2 className="font-semibold group-hover:text-primary">{item.title}</h2>
            <p className="text-sm leading-relaxed text-base-content/60">{item.description}</p>
          </Link>
        ))}
      </div>
    </>
  );
}
