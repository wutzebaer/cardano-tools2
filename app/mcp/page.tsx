import { formatLovelace } from "@cardano/format";
import { POOL_TICKER } from "@cardano/pool";
import { SITE_URL } from "@cardano/site";
import CopyButton from "@components/CopyButton";
import { ExternalLink, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ReactNode } from "react";
import { paymentSettings } from "./payment";
import { REQUESTS_PER_MINUTE } from "./rateLimit";

export const metadata: Metadata = {
  title: "MCP server for AI agents",
  description:
    "A free MCP server with Cardano chain data for Claude, ChatGPT, Cursor and other AI agents: staking check, stake pools, governance votes, tokens and transactions. A rewards report for taxes is paid per call in ADA with x402.",
  alternates: { canonical: "/mcp" },
};

const MCP_URL = `${SITE_URL}/api/mcp`;

const CLAUDE_CODE = `claude mcp add --transport http cardano-tools ${MCP_URL}`;
const CURSOR = JSON.stringify({ mcpServers: { "cardano-tools": { url: MCP_URL } } }, null, 2);
const VS_CODE = JSON.stringify({ servers: { "cardano-tools": { type: "http", url: MCP_URL } } }, null, 2);

const TOOLS: { name: string; text: string; paid?: boolean }[] = [
  { name: "check_staking", text: "Where an address or $handle stakes and whether that is fine: pool, fees, saturation, retirement, returns, DRep, and better pools if there is a problem." },
  { name: "pool_info", text: "A stake pool by ticker or pool id: fees, pledge, stake, delegators, blocks and returns of the last epochs, what stands out." },
  { name: "governance_votes", text: "What Cardano is voting on, in plain words, and how the DRep and the pool of an address voted." },
  { name: "token_search", text: "The tokens and NFTs of a policy id, or one token by its fingerprint or ADA Handle." },
  { name: "token_details", text: "One token or NFT: name, supply, standard, metadata and its policy script." },
  { name: "explain_transaction", text: "A transaction by its hash: confirmed or not, who got how much ADA, its metadata and message." },
  { name: "staking_rewards_report", text: "Staking rewards of one calendar year, each payout with its EUR or USD value on the payout day, per month and year.", paid: true },
];

const QUESTIONS = [
  "Is $myhandle staked with a good pool?",
  "Compare the stake pools TOOLS and BALNC.",
  "Which governance actions are open right now, and how did my DRep vote?",
  "What happened in transaction 1a2b…?",
  "Make my staking rewards report for 2025 in EUR.",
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

  return (
    <>
      <PageHeader title="MCP server">Cardano chain data for Claude, ChatGPT, Cursor and every other AI agent</PageHeader>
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
            {TOOLS.filter((tool) => !tool.paid || payments).map((tool) => (
              <div key={tool.name} className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
                <dt className="shrink-0 font-mono text-[13px] font-semibold text-base-content/80 sm:w-52">{tool.name}</dt>
                <dd>
                  {tool.text} <span className={tool.paid ? "font-medium text-warning" : "text-success"}>{tool.paid ? `${price} per call.` : "Free."}</span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="text-base-content/50">Questions to try: {QUESTIONS.map((question) => `“${question}”`).join(" ")}</p>
        </Section>

        <Section title="Prices">
          <p>
            Everything on this website stays free, and so do all tools of the server but one.
            {payments ? (
              <>
                {" "}
                The rewards report for a year costs {price} per call, paid in ADA on Cardano mainnet with <ExternalLinkText href="https://www.x402.org/">x402</ExternalLinkText>, the open standard for payments by agents.
              </>
            ) : (
              <> A rewards report for a year, paid per call in ADA with x402, follows soon. Until then the same report is free on the page <Link href="/tax" className="text-primary hover:underline">Rewards report</Link>.</>
            )}
          </p>
          {payments ? (
            <p>
              The agent signs a transaction to <Code>{payments.payTo}</Code> and hands it over unsent. The server checks it, makes the report and only then sends the transaction to the chain: if the report fails,
              nothing is sent and nothing is paid. A transaction pays for one report.{" "}
              {payments.facilitatorUrl ? (
                <>
                  Payments are checked and sent by the public x402 facilitator of the pool at <ExternalLinkText href={payments.facilitatorUrl}>{payments.facilitatorUrl.replace(/^https?:\/\//, "")}</ExternalLinkText>, free
                  for anybody who wants to take ADA from agents.
                </>
              ) : (
                <>Payments are checked against the pool&apos;s own node, no outside service is involved.</>
              )} Chat apps like Claude or ChatGPT cannot pay by themselves yet; agents with an x402 client and a Cardano wallet can, for
              example with the packages <Code>@x402/mcp</Code> and <Code>@x402/cardano</Code>. The same report stays free on the page{" "}
              <Link href="/tax" className="text-primary hover:underline">
                Rewards report
              </Link>
              .
            </p>
          ) : null}
        </Section>

        <p>
          Per IP address up to {REQUESTS_PER_MINUTE} requests per minute are answered. The server counts how often each tool is called, nothing about what was asked. Answers are information from the chain, not financial or
          tax advice.
        </p>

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
