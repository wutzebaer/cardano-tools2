import { POOL_TICKER } from "@cardano/pool";
import { SITE_URL } from "@cardano/site";
import {
  ArrowRightStartOnRectangleIcon,
  BuildingLibraryIcon,
  CalculatorIcon,
  CodeBracketIcon,
  CpuChipIcon,
  DocumentTextIcon,
  FireIcon,
  GiftIcon,
  LockClosedIcon,
  RectangleStackIcon,
  RocketLaunchIcon,
  ScaleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Squares2X2Icon,
  WalletIcon,
} from "@heroicons/react/24/outline";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ReactNode, Suspense } from "react";
import CheckForm from "./check/CheckForm";
import LiveBox from "./LiveBox";
import { GUIDES } from "./guides/guides";

export const metadata: Metadata = {
  title: { absolute: "Cardano Tools · Free toolbox for Cardano: mint NFTs, staking check, tax report" },
  description:
    "Free and open source tools for Cardano, straight from your wallet: mint and burn NFTs and tokens, check your staking, staking rewards report for taxes, governance votes in plain words and reward airdrops for pool delegators. No account, no service fee.",
  alternates: { canonical: "/" },
};

type Tool = { href: string; icon: ReactNode; title: string; text: string };

/** The tools, grouped by who they are for, like the sidebar. */
const GROUPS: { title: string; tools: Tool[] }[] = [
  {
    title: "For everybody who holds ADA",
    tools: [
      { href: "/check", icon: <ShieldCheckIcon />, title: "Staking check", text: "Is your pool active, saturated or retiring, what do its fees cost you and are rewards waiting?" },
      { href: "/wrapped", icon: <SparklesIcon />, title: "Cardano Wrapped", text: "Your year on Cardano in one picture: rewards, transactions, pool, vote and the title you earned." },
      { href: "/votes", icon: <ScaleIcon />, title: "Governance", text: "What Cardano is voting on, in plain words, and how your DRep and your pool voted." },
      { href: "/treasury", icon: <BuildingLibraryIcon />, title: "Treasury", text: "What the treasury of Cardano holds, how much of it is left and every payment made out of it." },
      { href: "/tax", icon: <CalculatorIcon />, title: "Rewards report", text: "Staking rewards per epoch with their EUR or USD value on the payout day, per year, as CSV or PDF." },
      { href: "/statement", icon: <DocumentTextIcon />, title: "Wallet statement", text: "Every transaction of a wallet with its value at the time, for your tax return." },
      { href: "/gift", icon: <GiftIcon />, title: "Gift link", text: "Put ADA, tokens or NFTs into a link and send it by chat or on a card. Until it is claimed you can take it back." },
      { href: "/timelock", icon: <LockClosedIcon />, title: "Timelock", text: "Lock ADA and tokens away until a date and take them back afterwards." },
      { href: "/tidy", icon: <RectangleStackIcon />, title: "Tidy wallet", text: "Bundle the tokens, free the ADA tied to them and set outputs aside for collateral." },
      { href: "/close", icon: <ArrowRightStartOnRectangleIcon />, title: "Close wallet", text: "Move everything to a new wallet in one go, tokens and staking deposit included." },
    ],
  },
  {
    title: "For collectors and creators",
    tools: [
      { href: "/browse", icon: <Squares2X2Icon />, title: "Browse tokens", text: "The newest NFTs and tokens as they are minted, and whether their policy is locked." },
      { href: "/my", icon: <WalletIcon />, title: "My wallet", text: "Your ADA, NFTs and tokens, and what they are worth." },
      { href: "/mint", icon: <RocketLaunchIcon />, title: "Mint & drop", text: "Mint CIP-68 NFTs and fungible tokens with royalties, or sell an NFT drop that mints on purchase." },
      { href: "/burn", icon: <FireIcon />, title: "Burn", text: "Burn tokens of your own policies, reference NFTs included." },
    ],
  },
  {
    title: "For pool operators and developers",
    tools: [
      { href: "/rewards", icon: <GiftIcon />, title: "Reward stakers", text: "Airdrop ADA and tokens to the delegators of a pool, proportional to their stake." },
      { href: "/koios", icon: <CodeBracketIcon />, title: "Koios & Submit API", text: "A public Koios API and a submit endpoint for mainnet, free and without a token." },
      { href: "/mcp", icon: <CpuChipIcon />, title: "MCP server for AI", text: "Ask Claude, ChatGPT or Cursor about staking, pools, governance, tokens and transactions." },
    ],
  },
];

const PROMISES = [
  { title: "Your keys stay yours", short: "Keys stay in your wallet", icon: <ShieldCheckIcon />, text: "Every transaction is built in your browser and signed in your own wallet." },
  { title: "Open source", short: "MIT licensed on GitHub", icon: <CodeBracketIcon />, text: "The code is on GitHub under the MIT license, for anybody to check." },
  { title: "Free", short: "Only the Cardano network fee", icon: <WalletIcon />, text: "No account and no service fee. You only pay the network fee of Cardano." },
];

const FAQ = [
  {
    question: "Is Cardano Tools really free?",
    answer: `Yes. There is no account and no service fee, you only pay the fee of the Cardano network. The site is paid for by its stake pool [${POOL_TICKER}]: delegating to it keeps the tools free.`,
  },
  {
    question: "Which wallets work?",
    answer: "Every CIP-30 wallet in the browser, for example Eternl, Lace, Vespr or Typhon. In the Eternl app the site is listed in the dApp browser.",
  },
  {
    question: "Can the site take my ADA or tokens?",
    answer: "No. The site never sees your keys. Each transaction is shown in your wallet and only sent once you have signed it there, so you see exactly what leaves your wallet.",
  },
  {
    question: "How do I mint an NFT on Cardano without code?",
    answer: "Connect your wallet on the Mint page, upload the image, fill in name and description and sign. The files are stored on IPFS for you and the token is minted as a CIP-68 NFT, with royalties if you like.",
  },
  {
    question: "How do I report Cardano staking rewards for taxes?",
    answer: "Enter your stake address on the Rewards report page. It lists every reward with its EUR or USD value on the day it was paid, with totals per year, as CSV or for printing.",
  },
];

/** Structured data for search engines: what the site is and the questions above. */
const JSON_LD = [
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Cardano Tools",
    url: SITE_URL,
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
    description: "Free, non-custodial and open source toolbox for the Cardano blockchain.",
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map((item) => ({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } })),
  },
];

/** The live box reads the pool from the chain: the page is put together anew every few minutes */
export const revalidate = 300;

export default function Page() {
  return (
    <div className="flex flex-col gap-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }} />

      <section className="grid items-start gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-5">
          <p className="section-label text-primary">Free · non-custodial · open source</p>
          <h1 className="text-4xl leading-[1.02] font-extrabold tracking-[-0.045em] sm:text-6xl">The toolbox for your Cardano wallet.</h1>
          <p className="max-w-xl text-base leading-relaxed text-base-content/60 sm:text-lg">
            Check your staking, report your rewards for taxes, follow governance, mint and burn NFTs and tokens. No account and no service fee.
          </p>
          <div className="max-w-xl">
            <CheckForm autoSubmit={false} submitLabel="Check staking" />
          </div>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-base-content/60">
            {PROMISES.map((promise) => (
              <li key={promise.title} className="flex items-center gap-2" title={promise.text}>
                <span className="text-primary [&>svg]:size-4">{promise.icon}</span>
                {promise.short}
              </li>
            ))}
          </ul>
        </div>
        <Suspense fallback={null}>
          <LiveBox />
        </Suspense>
      </section>

      {GROUPS.map((group) => (
        <section key={group.title} className="flex flex-col gap-4">
          <h2 className="section-label">{group.title}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {group.tools.map((tool) => (
              <Link key={tool.href} href={tool.href} className="surface group flex gap-4 p-5 transition-colors hover:border-primary/60">
                <div className="icon-brand flex size-10 shrink-0 items-center justify-center rounded-field [&>svg]:size-5">{tool.icon}</div>
                <div className="flex flex-col gap-1">
                  <h3 className="font-semibold group-hover:text-primary">{tool.title}</h3>
                  <p className="text-sm leading-relaxed text-base-content/60">{tool.text}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section className="surface flex flex-col items-start gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
        <Image src="/images/cardano-tools-pool.png" alt="" width={72} height={72} className="size-16 shrink-0 rounded-full" />
        <div className="flex grow flex-col gap-1">
          <h2 className="text-brand text-xl font-semibold tracking-tight">Paid for by a stake pool, not by you</h2>
          <p className="text-sm leading-relaxed text-base-content/60">
            Cardano Tools is run by the independent stake pool [{POOL_TICKER}], with 0% margin and making blocks since 2021. Delegate to it and you earn staking
            rewards while your stake keeps these tools free. Your ADA never leaves your wallet.
          </p>
        </div>
        <Link href="/pool" className="btn btn-primary shrink-0">
          Stake with [{POOL_TICKER}]
        </Link>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-brand text-xl font-semibold tracking-tight">Guides</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {GUIDES.map((item) => (
            <Link key={item.slug} href={`/guides/${item.slug}`} className="surface group flex flex-col gap-2 p-5 transition-colors hover:border-primary/60">
              <h3 className="font-semibold group-hover:text-primary">{item.title}</h3>
              <p className="text-sm leading-relaxed text-base-content/60">{item.description}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-brand text-xl font-semibold tracking-tight">Questions</h2>
        <div className="flex flex-col gap-2">
          {FAQ.map((item) => (
            <details key={item.question} className="surface group p-5">
              <summary className="cursor-pointer font-semibold marker:text-primary">{item.question}</summary>
              <p className="mt-2 text-sm leading-relaxed text-base-content/65">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
