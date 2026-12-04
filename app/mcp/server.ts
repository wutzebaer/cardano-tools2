/**
 * The MCP server of the site: Cardano chain data for AI agents. The tools are free; the report of a year's staking
 * rewards is paid with x402 in ADA, and only offered while payments are set up (see `payment.ts`). Server only.
 */
import { formatLovelace } from "@cardano/format";
import { SITE_URL } from "@cardano/site";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import packageJson from "../../package.json";
import { countMcpCall } from "../stats/statsStore";
import { paidToolWrapper, paymentSettings } from "./payment";
import { checkStaking, explainTransaction, governance, poolInfo, rewardsReport, tokenDetails, tokenSearch, ToolError } from "./tools";

const INSTRUCTIONS = `Cardano mainnet data from Cardano Tools (${SITE_URL}), read from the site's own cardano-db-sync.
Addresses can be given as stake address (stake1…), payment address (addr1…) or ADA Handle ($name).
Balances are not disclosed. Answers are information, not financial or tax advice.`;

/** A tool's answer as JSON text; a failure the agent can fix is an error result, anything else is logged. */
async function respond(tool: string, run: () => Promise<unknown>) {
  void countMcpCall(tool);
  try {
    const value = await run();
    return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 1) }] };
  } catch (error) {
    if (!(error instanceof ToolError)) console.error(`mcp: ${tool}`, error);
    const text = error instanceof ToolError ? error.message : "The chain data could not be read right now, please try again in a moment.";
    return { content: [{ type: "text" as const, text }], isError: true };
  }
}

const READ_ONLY = { readOnlyHint: true, openWorldHint: true } as const;

const address = z.string().min(3).max(130).describe("Stake address (stake1…), payment address (addr1…) or ADA Handle ($name)");

export const REPORT_TOOL = "staking_rewards_report";

export async function createMcpServer() {
  const server = new McpServer({ name: "cardano-tools", title: "Cardano Tools", version: packageJson.version, websiteUrl: `${SITE_URL}/mcp` }, { instructions: INSTRUCTIONS });

  server.registerTool(
    "check_staking",
    {
      title: "Staking check",
      description:
        "Where a Cardano address stakes and whether that is fine: its pool with fees, saturation, retirement and recent returns, its vote delegation (DRep), what stands out, and better pools if the current one has a problem. No balances.",
      inputSchema: { address },
      annotations: READ_ONLY,
    },
    async ({ address }) => respond("check_staking", () => checkStaking(address))
  );

  server.registerTool(
    "pool_info",
    {
      title: "Stake pool",
      description: "A Cardano stake pool by ticker or pool id: fees, pledge, stake, saturation, delegators, blocks and returns of the last epochs, upcoming changes and what stands out.",
      inputSchema: { pool: z.string().min(1).max(64).describe("Ticker such as TOOLS, or pool id (pool1…)") },
      annotations: READ_ONLY,
    },
    async ({ pool }) => respond("pool_info", () => poolInfo(pool))
  );

  server.registerTool(
    "governance_votes",
    {
      title: "Governance",
      description:
        "Cardano governance actions open for voting (and, if asked, recently decided ones) in plain words, with the number of DReps, pools and committee members that voted yes, no or abstain so far. With an address: how its DRep and its pool voted on each. A DRep id (drep1…) shows that DRep's votes.",
      inputSchema: {
        address: address.optional().describe("Optional: stake address, payment address, $handle or DRep id (drep1…)"),
        include_closed: z.boolean().optional().describe("Also list actions that were decided recently. Default false"),
      },
      annotations: READ_ONLY,
    },
    async ({ address, include_closed }) => respond("governance_votes", () => governance(address, include_closed ?? false))
  );

  server.registerTool(
    "token_search",
    {
      title: "Tokens of a policy",
      description: "The Cardano native tokens and NFTs minted under a policy id (a collection), the newest first, or one token found by its fingerprint or ADA Handle: name, fingerprint, policy id, quantity and image.",
      inputSchema: { query: z.string().min(2).max(64).describe("Policy id (56 hex characters), fingerprint (asset1…) or ADA Handle ($name)") },
      annotations: READ_ONLY,
    },
    async ({ query }) => respond("token_search", () => tokenSearch(query))
  );

  server.registerTool(
    "token_details",
    {
      title: "Token details",
      description: "One Cardano token or NFT: name, total supply, standard (CIP-25/CIP-68), metadata, policy script and the transaction it was last minted in.",
      inputSchema: { token: z.string().min(10).max(130).describe("Fingerprint (asset1…) or policyId.assetNameHex") },
      annotations: READ_ONLY,
    },
    async ({ token }) => respond("token_details", () => tokenDetails(token))
  );

  server.registerTool(
    "explain_transaction",
    {
      title: "Explain a transaction",
      description: "A Cardano transaction by its hash: whether it is confirmed, the addresses it paid and how much ADA, its metadata and the message in it (CIP-20) if there is one.",
      inputSchema: { tx_hash: z.string().length(64).describe("Transaction hash, 64 hex characters") },
      annotations: READ_ONLY,
    },
    async ({ tx_hash }) => respond("explain_transaction", () => explainTransaction(tx_hash))
  );

  const settings = paymentSettings();
  if (settings) {
    const price = formatLovelace(settings.priceLovelace, { unit: " ADA" });
    const description = `Staking rewards of a Cardano address in one calendar year (UTC), each payout with the ADA price and its value in EUR or USD on the payout day, totals per month and year. For tax returns. Costs ${price}, paid with x402 on Cardano mainnet; nothing is charged if the report fails.`;
    const paid = await paidToolWrapper(REPORT_TOOL, description);
    if (paid) {
      server.registerTool(
        REPORT_TOOL,
        {
          title: "Staking rewards report (paid)",
          description,
          inputSchema: {
            address,
            year: z.number().int().min(2017).max(new Date().getUTCFullYear()).describe("Calendar year of the payouts"),
            currency: z.enum(["EUR", "USD"]).optional().describe("Currency of the values. Default EUR"),
          },
          annotations: READ_ONLY,
        },
        paid(async (args) => respond(REPORT_TOOL, () => rewardsReport(String(args.address), Number(args.year), String(args.currency ?? "EUR"))))
      );
    }
  }

  return server;
}
