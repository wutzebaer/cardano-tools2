/**
 * Payment for the tools of the MCP server that cost something, with x402 in ADA on Cardano.
 *
 * The agent signs a transaction that pays the price to MCP_PAY_TO and hands it over unsent. The server checks it,
 * runs the tool and only then sends the transaction to the chain; a tool that fails costs nothing. Checking and
 * sending is done by the pool's own x402 facilitator at X402_FACILITATOR_URL, no outside service is involved.
 * The rewards report is free while MCP_REPORT_PRICE_LOVELACE is not set or 0. With a price it is paid, and without
 * MCP_PAY_TO and X402_FACILITATOR_URL it is not offered at all. Server only.
 */
import { NETWORK } from "@cardano/network";
import { SITE_URL } from "@cardano/site";
import { decodeCardanoTransaction } from "@x402/cardano";
import { ExactCardanoScheme as CardanoServerScheme } from "@x402/cardano/exact/server";
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server";
import { createPaymentWrapper, extractPaymentFromMeta, type MCPToolCallback } from "@x402/mcp";
import { promises as fs } from "node:fs";
import path from "node:path";

/** The x402 name of the network the site runs on, `cardano:mainnet` live */
export const X402_NETWORK = `cardano:${NETWORK.name}` as const;

/** One ADA: about what an output must hold at least on Cardano, so a payment cannot be smaller. */
const MIN_PRICE_LOVELACE = 1_000_000;

/** Price of the rewards report in lovelace, 0 while it is free; a price above 0 is at least one ADA. */
export function reportPriceLovelace() {
  const price = Number(process.env.MCP_REPORT_PRICE_LOVELACE?.trim() || 0);
  if (!Number.isSafeInteger(price) || price <= 0) return 0;
  return Math.max(price, MIN_PRICE_LOVELACE);
}

/** The public x402 facilitator of the pool, if one is set up. */
export function facilitatorUrl() {
  return process.env.X402_FACILITATOR_URL?.trim() || null;
}

/** The chain has to hold the payment, a block is enough for an amount this small. */
const CONFIRMATIONS = 0;

export interface PaymentSettings {
  payTo: string;
  priceLovelace: number;
  /** The x402 facilitator that checks and sends the payments */
  facilitatorUrl: string;
}

/** What the environment sets up for payments, null while the report is free or payments are not set up. */
export function paymentSettings(): PaymentSettings | null {
  const payTo = process.env.MCP_PAY_TO?.trim();
  const facilitator = facilitatorUrl();
  const priceLovelace = reportPriceLovelace();
  if (!payTo || !facilitator || !priceLovelace) return null;
  return { payTo, priceLovelace, facilitatorUrl: facilitator };
}

// the routes of the site are built apart, the payment state has to be the same object for all of them
const shared = globalThis as {
  mcpResourceServer?: Promise<x402ResourceServer>;
  /** Payments of tool calls under way, by transaction id */
  mcpRunning?: Set<string>;
  mcpPaid?: Promise<Set<string>>;
};

/** Set up once; a facilitator that cannot be reached is asked again on the next call. */
function resourceServer(settings: PaymentSettings) {
  shared.mcpResourceServer ??= (async () => {
    const server = new x402ResourceServer(new HTTPFacilitatorClient({ url: settings.facilitatorUrl })).register(X402_NETWORK, new CardanoServerScheme());
    await server.initialize();
    return server;
  })().catch((error) => {
    shared.mcpResourceServer = undefined;
    throw error;
  });
  return shared.mcpResourceServer;
}

// in the data directory of the server, next to the statistics
const PAID_FILE = path.join(process.env.ALERTS_DIR || "/data", "mcp-payments.json");

/** Ids of the transactions that paid for a tool call that was answered. */
function paidTransactions() {
  shared.mcpPaid ??= fs
    .readFile(PAID_FILE, "utf8")
    .then((text) => new Set((JSON.parse(text) as { txHash: string }[]).map((entry) => entry.txHash)))
    .catch(() => new Set<string>());
  return shared.mcpPaid;
}

async function recordPaid(txHash: string, tool: string) {
  const paid = await paidTransactions();
  paid.add(txHash);
  const entries = await fs
    .readFile(PAID_FILE, "utf8")
    .then((text) => JSON.parse(text) as unknown[])
    .catch((): unknown[] => []);
  entries.push({ txHash, tool, at: new Date().toISOString() });
  // a list that cannot be written still holds in memory until the next restart
  await fs.writeFile(PAID_FILE, JSON.stringify(entries)).catch(() => undefined);
  // the hash is public on chain; in the log it tells the operator what was paid for
  console.log(`mcp: ${tool} paid with ${txHash}`);
}

const txHashOf = (payload: unknown) => {
  try {
    return decodeCardanoTransaction((payload as { transaction: string }).transaction).txHash.toLowerCase();
  } catch {
    return null;
  }
};

/**
 * Wraps the handler of a paid tool: without a payment the agent is told the price, with one the tool runs and the
 * payment is sent afterwards. Null while payments are off or the facilitator cannot be reached.
 */
export async function paidToolWrapper(tool: string, description: string) {
  const settings = paymentSettings();
  if (!settings) return null;
  const server = await resourceServer(settings).catch((error) => {
    console.error("mcp: payments unavailable", error);
    return null;
  });
  if (!server) return null;
  const accepts = await server.buildPaymentRequirements({
    scheme: "exact",
    network: X402_NETWORK,
    payTo: settings.payTo,
    price: { amount: String(settings.priceLovelace), asset: "lovelace" },
    maxTimeoutSeconds: 600,
    extra: { confirmationPolicy: { l1Confirmations: CONFIRMATIONS } },
  });
  shared.mcpRunning ??= new Set();
  const running = shared.mcpRunning;
  const paid = createPaymentWrapper(server, {
    accepts,
    resource: { url: `mcp://tool/${tool}`, description, mimeType: "application/json", serviceName: "Cardano Tools", iconUrl: `${SITE_URL}/icon.svg` },
    hooks: {
      onAfterSettlement: async ({ paymentPayload, toolName }) => {
        const txHash = txHashOf(paymentPayload.payload);
        if (txHash) await recordPaid(txHash, toolName);
      },
    },
  });
  type Handler = Parameters<typeof paid>[0];
  return (handler: Handler): MCPToolCallback => {
    const wrapped = paid(handler);
    // A transaction pays for one answer. The facilitator accepts the same transaction again on purpose, so that a
    // payment waiting for its block can be retried; telling a second call apart from a retry is up to the server.
    return async (args, extra) => {
      const payment = extractPaymentFromMeta({ name: tool, arguments: args, _meta: (extra as { _meta?: Record<string, unknown> })?._meta });
      const txHash = payment ? txHashOf(payment.payload) : null;
      if (!txHash) return wrapped(args, extra);
      if (running.has(txHash) || (await paidTransactions()).has(txHash)) {
        return { content: [{ type: "text" as const, text: "This payment was used for an answer already, or is being used right now. Sign a new one." }], isError: true };
      }
      running.add(txHash);
      try {
        return await wrapped(args, extra);
      } finally {
        running.delete(txHash);
      }
    };
  };
}
