import { SITE_URL } from "@cardano/site";
import { ArrowLeftIcon, ArrowRightIcon } from "@heroicons/react/24/outline";
import type { Metadata } from "next";
import Link from "next/link";
import { ReactNode } from "react";
import { guide, GuideSlug } from "./guides";

export function guideMetadata(slug: GuideSlug): Metadata {
  const { title, description } = guide(slug);
  return {
    title,
    description,
    alternates: { canonical: `/guides/${slug}` },
    openGraph: { title, description, type: "article" },
  };
}

/** A guide: heading, text and at the end the tool it leads to. */
export function Article({ slug, children, tool }: { slug: GuideSlug; children: ReactNode; tool: { href: string; label: string } }) {
  const { title, description } = guide(slug);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: title,
    description,
    url: `${SITE_URL}/guides/${slug}`,
    publisher: { "@type": "Organization", name: "Cardano Tools", url: SITE_URL },
  };
  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Link href="/guides" className="flex w-fit items-center gap-1.5 text-sm text-base-content/55 hover:text-base-content">
        <ArrowLeftIcon className="size-4" />
        Guides
      </Link>
      <header className="flex flex-col gap-3">
        <h1 className="text-brand text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        <p className="text-base leading-relaxed text-base-content/65">{description}</p>
      </header>
      <div className="guide-text flex flex-col gap-4 text-[15px] leading-relaxed text-base-content/80 [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-base-content [&_li]:ml-5 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ul]:list-disc [&_ul]:space-y-2 [&_a]:text-primary [&_a]:underline [&_strong]:text-base-content">
        {children}
      </div>
      <Link href={tool.href} className="btn btn-primary mt-2 w-fit gap-2">
        {tool.label}
        <ArrowRightIcon className="size-4" />
      </Link>
    </article>
  );
}
