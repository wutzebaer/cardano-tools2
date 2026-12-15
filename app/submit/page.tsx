import { POOL_TICKER } from "@cardano/pool";
import CopyButton from "@components/CopyButton";
import { PageHeader } from "@components/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { ReactNode } from "react";

export const metadata: Metadata = {
  alternates: { canonical: "/submit" },
  title: "Submit API",
  description: "A public submit API for Cardano mainnet, served by the stake pool behind Cardano Tools: post a signed transaction and it goes to the network, no token needed.",
};

const SUBMIT_URL = "https://submit.cardano-tools.io/api/submit/tx";
const KOIOS_URL = "https://koios.cardano-tools.io/api/v1/submittx";
const CURL = `curl -X POST -H "Content-Type: application/cbor" --data-binary @tx.signed.cbor ${SUBMIT_URL}`;
const TO_BINARY = "jq -r .cborHex tx.signed | xxd -r -p > tx.signed.cbor";

function Code({ children }: { children: ReactNode }) {
  return <code className="break-all font-mono text-[13px] text-base-content/80">{children}</code>;
}

/** A line to copy; `copy` where less than the shown line is wanted, the address without its method. */
function Command({ children, copy = children }: { children: string; copy?: string }) {
  return (
    <div className="flex items-start gap-2">
      <pre className="min-w-0 grow overflow-x-auto rounded-field border border-line bg-base-300 px-3 py-2 font-mono text-[13px] text-base-content/80">{children}</pre>
      <CopyButton text={copy}>Copy</CopyButton>
    </div>
  );
}

const ANSWERS: [string, string][] = [
  ["202", "The node took the transaction. The answer is its transaction ID as a JSON string. It is on chain once a block contains it."],
  ["400", "The node refused the transaction. The answer is its error message as JSON: an input that is spent already, a fee that is too low, a missing signature."],
  ["415", "The Content-Type header is missing or not application/cbor."],
  ["429", "Too many transactions from your IP address, see the limits below."],
];

export default function Page() {
  return (
    <>
      <PageHeader title="Submit API" art="submit">Send signed transactions to Cardano mainnet, free to use and without a token</PageHeader>
      <div className="flex flex-col gap-6 text-sm text-base-content/65">
        <p>
          A signed transaction you post here is handed to the node of the stake pool [{POOL_TICKER}] and spreads from there into the network. The service is the cardano-submit-api that comes with the Cardano node, so
          whatever speaks its interface works with it: a wallet that lets you set a submit endpoint of your own, a script around cardano-cli, your own app. Requests from a page in a browser are answered as well.
        </p>

        <section className="surface flex flex-col gap-4 p-4 sm:p-5">
          <h2 className="text-base font-semibold text-base-content">Endpoints</h2>
          <div className="flex flex-col gap-1">
            <p>The path of the cardano-submit-api, the one wallets expect:</p>
            <Command copy={SUBMIT_URL}>{`POST ${SUBMIT_URL}`}</Command>
          </div>
          <div className="flex flex-col gap-1">
            <p>
              The same service at the address of the <Link href="/koios" className="text-primary hover:underline">Koios API</Link>:
            </p>
            <Command copy={KOIOS_URL}>{`POST ${KOIOS_URL}`}</Command>
          </div>
        </section>

        <section className="surface flex flex-col gap-3 p-4 sm:p-5">
          <h2 className="text-base font-semibold text-base-content">Request</h2>
          <p>
            The body is the signed transaction as raw CBOR, the bytes themselves and not their hex text. The header <Code>Content-Type: application/cbor</Code> is required.
          </p>
          <Command>{CURL}</Command>
          <p>
            cardano-cli writes a signed transaction as JSON with the bytes in hex in its field <Code>cborHex</Code>. Turn them into a binary file first:
          </p>
          <Command>{TO_BINARY}</Command>
        </section>

        <section className="surface flex flex-col gap-3 p-4 sm:p-5">
          <h2 className="text-base font-semibold text-base-content">Answers</h2>
          <dl className="flex flex-col gap-2">
            {ANSWERS.map(([status, meaning]) => (
              <div key={status} className="flex gap-3">
                <dt className="w-10 shrink-0 font-mono text-[13px] font-semibold text-base-content/80">{status}</dt>
                <dd>{meaning}</dd>
              </div>
            ))}
          </dl>
        </section>

        <p>Per IP address up to 10 transactions per minute and 1,000 per day are taken, at both addresses. The service is for mainnet only.</p>
      </div>
    </>
  );
}
