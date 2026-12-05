/**
 * The MCP server of the site: Cardano chain data for AI agents. The tools are free; the report of a year's staking
 * rewards can be paid with x402 in ADA by setting a price, and is free without one (see `payment.ts`). Server only.
 */
import { formatLovelace } from "@cardano/format";
import { SITE_URL } from "@cardano/site";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import packageJson from "../../package.json";
import { countMcpCall } from "../stats/statsStore";
import { paidToolWrapper, paymentSettings, reportPriceLovelace } from "./payment";
import { accountStatement, cardanoWrapped, mintTokenLink, recentMints, rewardDelegatorsLink, timelockLink, WALLET_PAGES, walletPageLink } from "./siteTools";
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
/** The link tools only build a link: the wallet owner signs on the page, if at all. */
const LINK_ONLY = { readOnlyHint: true, openWorldHint: false } as const;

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

  server.registerTool(
    "account_statement",
    {
      title: "Account statement",
      description:
        "Transactions and rewards of a Cardano address in one calendar year (UTC): when, what (received, sent, staking reward, withdrawal…), the change in ADA and, with a currency, its value at the time, with totals. No balance.",
      inputSchema: {
        address,
        year: z.number().int().min(2017).max(new Date().getUTCFullYear()).describe("Calendar year"),
        currency: z.enum(["EUR", "USD"]).optional().describe("Optional: also give each entry's value at the time"),
      },
      annotations: READ_ONLY,
    },
    async ({ address, year, currency }) => respond("account_statement", () => accountStatement(address, year, currency))
  );

  server.registerTool(
    "cardano_wrapped",
    {
      title: "Cardano Wrapped",
      description:
        "The year of a Cardano address in a few numbers, to share: staking rewards, epochs with rewards, transactions, since when it is on chain, its pool, its DRep and a light-hearted persona. No balance.",
      inputSchema: { address, year: z.number().int().min(2017).max(new Date().getUTCFullYear()).optional().describe("Calendar year, the running one if not given") },
      annotations: READ_ONLY,
    },
    async ({ address, year }) => respond("cardano_wrapped", () => cardanoWrapped(address, year))
  );

  server.registerTool(
    "recent_mints",
    {
      title: "Newest tokens",
      description: "The NFTs and tokens minted on Cardano most recently, newest first: name, fingerprint, policy id, quantity, image and a page for each.",
      inputSchema: { limit: z.number().int().min(1).max(100).optional().describe("How many, default 25") },
      annotations: READ_ONLY,
    },
    async ({ limit }) => respond("recent_mints", () => recentMints(limit ?? 25))
  );

  server.registerTool(
    "mint_token_link",
    {
      title: "Mint a token (link)",
      description:
        "A link to the mint page of Cardano Tools, filled in with a fungible token (name, amount, ticker, decimals, description). The user opens it, connects a wallet, checks and signs there; this tool signs nothing and holds no keys. For NFTs it points to the page, where images are uploaded.",
      inputSchema: {
        name: z.string().min(1).max(64).describe("Name of the token"),
        amount: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).describe("How many to mint, in the smallest unit"),
        ticker: z.string().max(9).optional().describe("Optional ticker, e.g. COIN"),
        decimals: z.number().int().min(0).max(19).optional().describe("Optional decimals for wallets"),
        description: z.string().max(500).optional(),
        url: z.string().max(200).optional().describe("Optional website, https://…"),
      },
      annotations: LINK_ONLY,
    },
    async (args) => respond("mint_token_link", async () => mintTokenLink(args))
  );

  server.registerTool(
    "reward_delegators_link",
    {
      title: "Reward pool delegators (link)",
      description:
        "A link to the page of Cardano Tools that sends ADA (and tokens) from a wallet to the delegators of a stake pool, in proportion to their stake, filled in with pool, amount, snapshot epoch, minimum stake and a message. The user checks every recipient and signs on the page; this tool signs nothing.",
      inputSchema: {
        pool: z.string().min(1).max(64).describe("Ticker or pool id (pool1…)"),
        ada: z.number().positive().optional().describe("ADA to distribute in total"),
        epoch: z.number().int().min(208).optional().describe("Epoch of the stake snapshot, the current one if not given"),
        min_stake_ada: z.number().min(0).optional().describe("Delegators with less stake get nothing, default 1000"),
        message: z.string().max(64).optional().describe("Message in the transactions, at most 64 bytes"),
      },
      annotations: LINK_ONLY,
    },
    async ({ pool, ada, epoch, min_stake_ada, message }) => respond("reward_delegators_link", () => rewardDelegatorsLink({ pool, ada, epoch, minStakeAda: min_stake_ada, message }))
  );

  server.registerTool(
    "timelock_link",
    {
      title: "Lock ADA until a date (link)",
      description:
        "A link to the timelock page of Cardano Tools, filled in with an amount of ADA and a date: the ADA is locked at a native script of the user's own key until then, and only the user can take it back afterwards. The user signs on the page; this tool signs nothing.",
      inputSchema: {
        ada: z.number().positive().optional().describe("ADA to lock"),
        until: z.string().max(40).optional().describe("Date and time it opens, ISO 8601, e.g. 2027-06-01T00:00:00Z"),
      },
      annotations: LINK_ONLY,
    },
    async ({ ada, until }) => respond("timelock_link", async () => timelockLink({ ada, until }))
  );

  server.registerTool(
    "wallet_page_link",
    {
      title: "Wallet pages (link)",
      description:
        "A link to a page of Cardano Tools that works with the user's own wallet: burn (burn own tokens), drops (NFT drops created in the browser), close_wallet (empty a wallet into a new one), wallet_viewer (what a wallet or address holds; with an address). The user acts and signs there.",
      inputSchema: {
        page: z.enum(WALLET_PAGES).describe("Which page"),
        address: address.optional().describe("Only for wallet_viewer: the address or $handle to show"),
      },
      annotations: LINK_ONLY,
    },
    async ({ page, address }) => respond("wallet_page_link", async () => walletPageLink(page, address))
  );

  const report = {
    address,
    year: z.number().int().min(2017).max(new Date().getUTCFullYear()).describe("Calendar year of the payouts"),
    currency: z.enum(["EUR", "USD"]).optional().describe("Currency of the values. Default EUR"),
  };
  const reportDescription =
    "Staking rewards of a Cardano address in one calendar year (UTC), each payout with the ADA price and its value in EUR or USD on the payout day, totals per month and year. For tax returns.";
  const makeReport = (args: Record<string, unknown>) => respond(REPORT_TOOL, () => rewardsReport(String(args.address), Number(args.year), String(args.currency ?? "EUR")));

  const settings = paymentSettings();
  if (!reportPriceLovelace()) {
    server.registerTool(REPORT_TOOL, { title: "Staking rewards report", description: reportDescription, inputSchema: report, annotations: READ_ONLY }, makeReport);
  } else if (settings) {
    // with a price the report is paid with x402; without the setup for payments it is not offered
    const price = formatLovelace(settings.priceLovelace, { unit: " ADA" });
    const description = `${reportDescription} Costs ${price}, paid with x402 on Cardano mainnet; nothing is charged if the report fails.`;
    const paid = await paidToolWrapper(REPORT_TOOL, description);
    if (paid) server.registerTool(REPORT_TOOL, { title: "Staking rewards report (paid)", description, inputSchema: report, annotations: READ_ONLY }, paid(makeReport));
  }

  return server;
}
