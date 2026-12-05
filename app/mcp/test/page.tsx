import { PageHeader } from "@components/ui";
import type { Metadata } from "next";
import PaidReportTest from "./PaidReportTest";

export const metadata: Metadata = {
  title: "Test of the paid MCP tool",
  robots: { index: false },
};

/** For the operator: pays for the rewards report once, the way an agent with a wallet does. Not linked anywhere. */
export default function Page() {
  return (
    <>
      <PageHeader title="Paid MCP tool, end to end">The way an AI agent with a wallet calls the rewards report</PageHeader>
      <div className="flex flex-col gap-4 text-sm text-base-content/65">
        <p>
          The page calls the tool <code className="font-mono text-[13px]">staking_rewards_report</code> of the MCP server at <code className="font-mono text-[13px]">/api/mcp</code>, gets the price, lets your wallet sign the
          payment and calls the tool again with it. The server checks the payment, makes the report and only then sends the transaction to the chain. While the tool is free, the first step already returns the report.
        </p>
        <PaidReportTest />
      </div>
    </>
  );
}
