import { formatLovelace } from "@cardano/format";
import { POOL_TICKER } from "@cardano/pool";
import { SITE_URL } from "@cardano/site";
import CopyButton from "@components/CopyButton";
import { ExternalLink, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ReactNode } from "react";
import { facilitatorUrl, paymentSettings, reportPriceLovelace } from "./payment";
import { REQUESTS_PER_MINUTE } from "./rateLimit";

export const metadata: Metadata = {
  title: "MCP server for AI agents",
  description:
    "A free MCP server with Cardano chain data for Claude, ChatGPT, Cursor and other AI agents: staking check, stake pools, governance votes, tokens, transactions, account statement, rewards report and links to mint, airdrop and lock with your own wallet.",
  alternates: { canonical: "/mcp" },
};

const MCP_URL = `${SITE_URL}/api/mcp`;

const CLAUDE_CODE = `claude mcp add --transport http cardano-tools ${MCP_URL}`;
const CURSOR = JSON.stringify({ mcpServers: { "cardano-tools": { url: MCP_URL } } }, null, 2);
const VS_CODE = JSON.stringify({ servers: { "cardano-tools": { type: "http", url: MCP_URL } } }, null, 2);

const TOOLS: { name: string; text: string; paid?: boolean; link?: boolean }[] = [
  { name: "check_staking", text: "Where an address or $handle stakes and whether that is fine: pool, fees, saturation, retirement, returns, DRep, and better pools if there is a problem." },
  { name: "pool_info", text: "A stake pool by ticker or pool id: fees, pledge, stake, delegators, blocks and returns of the last epochs, what stands out." },
  { name: "governance_votes", text: "What Cardano is voting on, in plain words, and how the DRep and the pool of an address voted." },
  { name: "token_search", text: "The tokens and NFTs of a policy id, or one token by its fingerprint or ADA Handle." },
  { name: "token_details", text: "One token or NFT: name, supply, standard, metadata and its policy script." },
  { name: "explain_transaction", text: "A transaction by its hash: confirmed or not, who got how much ADA, its metadata and message." },
  { name: "staking_rewards_report", text: "Staking rewards of one calendar year, each payout with its EUR or USD value on the payout day, per month and year.", paid: true },
  { name: "account_statement", text: "Transactions and rewards of an address in one year, with their value at the time if asked. No balance." },
  { name: "cardano_wrapped", text: "The year of an address in a few numbers to share: rewards, transactions, pool, DRep and a persona." },
  { name: "recent_mints", text: "The NFTs and tokens minted most recently." },
  { name: "mint_token_link", text: "A link to the mint page, filled in with a fungible token.", link: true },
  { name: "reward_delegators_link", text: "A link to the page that sends ADA to the delegators of a pool, filled in with pool, amount and message.", link: true },
  { name: "timelock_link", text: "A link to the timelock page, filled in with an amount and a date.", link: true },
  { name: "wallet_page_link", text: "A link to burning tokens, the NFT drops, closing a wallet or the wallet viewer.", link: true },
];

const QUESTIONS = [
  "Is $myhandle staked with a good pool?",
  "Compare the stake pools TOOLS and BALNC.",
  "Which governance actions are open right now, and how did my DRep vote?",
  "What happened in transaction 1a2b…?",
  "Make my staking rewards report for 2025 in EUR.",
  "Show me my Cardano Wrapped for this year.",
  "I want to mint 1,000,000 MYCOIN, give me the link.",
];

function Code({ children }: { children: ReactNode }) {
  return <code className="break-all font-mono text-[13px] text-base-content/80">{children}</code>;
}

/** A line or block to copy. */
function Command({ children }: { children: string }) {
  return (
    <div className="flex items-start gap-2">
      <pre className="min-w-0 grow overflow-x-auto rounded-field border border-line bg-base-300 px-3 py-2 font-mono text-[13px] text-base-content/80">{children}</pre>
      <CopyButton text={children}>Copy</CopyButton>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="surface flex flex-col gap-3 p-4 sm:p-5">
      <h2 className="text-base font-semibold text-base-content">{title}</h2>
      {children}
    </section>
  );
}

export default async function Page() {
  // whether payments are set up is read when the page is asked for, not when the site is built
  await connection();
  const payments = paymentSettings();
  const price = payments ? formatLovelace(payments.priceLovelace, { unit: " ADA" }) : null;
  const free = !reportPriceLovelace();
  const facilitator = facilitatorUrl();

  return (
    <>
      <PageHeader title="MCP server" art="mcp">Cardano chain data for Claude, ChatGPT, Cursor and every other AI agent</PageHeader>
      <div className="flex flex-col gap-6 text-sm text-base-content/65">
        <p>
          The tools of this site, as a server for the Model Context Protocol: ask your AI assistant about a staking address, a stake pool, a governance vote, a token or a transaction, and it reads the answer from the
          chain. The data comes from the cardano-db-sync of the stake pool [{POOL_TICKER}], the same as on the rest of the site. No account and no key; balances of addresses are not given out.
        </p>

        <Section title="Server address">
          <Command>{MCP_URL}</Command>
          <p>Streamable HTTP, without sessions and without sign-in. Opened in a browser, the address leads back to this page.</p>
        </Section>

        <Section title="Add it to your assistant">
          <div className="flex flex-col gap-1">
            <p className="font-medium text-base-content/85">Claude</p>
            <p>
              In Claude on the web or the desktop app: Settings, Connectors, <em>Add custom connector</em>, and paste the server address. In Claude Code:
            </p>
            <Command>{CLAUDE_CODE}</Command>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-medium text-base-content/85">ChatGPT</p>
            <p>With developer mode turned on in the settings of ChatGPT (Apps and connectors, Advanced), create a connector with the server address and no authentication.</p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-medium text-base-content/85">Cursor</p>
            <p>
              In <Code>~/.cursor/mcp.json</Code>, or <Code>.cursor/mcp.json</Code> in a project:
            </p>
            <Command>{CURSOR}</Command>
          </div>
          <div className="flex flex-col gap-1">
            <p className="font-medium text-base-content/85">VS Code and others</p>
            <p>
              In <Code>.vscode/mcp.json</Code>; other clients take the same address as an HTTP server:
            </p>
            <Command>{VS_CODE}</Command>
          </div>
        </Section>

        <Section title="Tools">
          <dl className="flex flex-col gap-3">
            {TOOLS.filter((tool) => !tool.paid || free || payments).map((tool) => (
              <div key={tool.name} className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
                <dt className="shrink-0 font-mono text-[13px] font-semibold text-base-content/80 sm:w-52">{tool.name}</dt>
                <dd>
                  {tool.text} <span className={tool.paid && !free ? "font-medium text-warning" : "text-success"}>{tool.paid && !free ? `${price} per call.` : "Free."}</span>
                </dd>
              </div>
            ))}
          </dl>
          <p>
            The tools ending in <Code>_link</Code> change nothing themselves. They give back a link to a page of this site, filled in where that helps; you open it, connect your wallet, check everything and sign there.
            No agent gets a key or signs for you. Closing a wallet is never filled in with an address, so that nobody can send you there with theirs.
          </p>
          <p className="text-base-content/50">Questions to try: {QUESTIONS.map((question) => `“${question}”`).join(" ")}</p>
        </Section>

        {free || !payments ? null : (
        <Section title="Prices">
          <p>
            Everything on this website stays free, and so do all tools of the server but one. The rewards report for a year costs {price} per call, paid in ADA on Cardano mainnet with{" "}
            <ExternalLinkText href="https://www.x402.org/">x402</ExternalLinkText>, the open standard for payments by agents.
          </p>
          {payments ? (
            <p>
              The agent signs a transaction to <Code>{payments.payTo}</Code> and hands it over unsent. The server checks it, makes the report and only then sends the transaction to the chain: if the report fails,
              nothing is sent and nothing is paid. A transaction pays for one report.{" "}
Payments are checked and sent by the pool&apos;s own x402 facilitator at{" "}
              <ExternalLinkText href={payments.facilitatorUrl}>{payments.facilitatorUrl.replace(/^https?:\/\//, "")}</ExternalLinkText>, on its own node: no outside service is involved. The facilitator is free for
              anybody who wants to take ADA from agents. Chat apps like Claude or ChatGPT cannot pay by themselves yet; agents with an x402 client and a Cardano wallet can, for
              example with the packages <Code>@x402/mcp</Code> and <Code>@x402/cardano</Code>. The same report stays free on the page{" "}
              <Link href="/tax" className="text-primary hover:underline">
                Rewards report
              </Link>
              .
            </p>
          ) : null}
        </Section>
        )}

        <p>
          All tools are free{free ? "" : " but the rewards report"}, without an account or a key, paid for by the stake pool [{POOL_TICKER}]. Per IP address up to {REQUESTS_PER_MINUTE} requests per minute are answered. The server counts how often each tool is called, nothing about what was asked. Answers are information from the chain, not financial or
          tax advice.
        </p>

        {free && facilitator ? (
          <p>
            For developers who want to take payments in ADA from agents: the pool also runs a public{" "}
            <ExternalLinkText href="https://www.x402.org/">x402</ExternalLinkText> facilitator for Cardano mainnet at{" "}
            <ExternalLinkText href={facilitator}>{facilitator.replace(/^https?:\/\//, "")}</ExternalLinkText>, on its own node and free to use. This server does not charge for anything with it at the moment.
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <ExternalLink href="https://modelcontextprotocol.io/">About MCP</ExternalLink>
          <ExternalLink href="https://github.com/wutzebaer/cardano-tools2">Source code</ExternalLink>
          <Link href="/koios" className="btn btn-sm gap-2 border-line bg-base-300 hover:border-line-strong">
            Koios API
          </Link>
        </div>
      </div>
    </>
  );
}

function ExternalLinkText({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
      {children}
    </a>
  );
}
