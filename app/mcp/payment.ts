/**
 * Payment for the tools of the MCP server that cost something, with x402 in ADA on Cardano.
 *
 * The agent signs a transaction that pays the price to MCP_PAY_TO and hands it over unsent. The server checks it,
 * runs the tool and only then sends the transaction to the chain; a tool that fails costs nothing. Checking and
 * sending is done by a facilitator: the one at X402_FACILITATOR_URL, or, without one or while it cannot be reached,
 * the facilitator logic of `@x402/cardano` inside this server, asking the pool's own Koios API at X402_KOIOS_URL.
 * Without MCP_PAY_TO, or with neither of the two, the paid tools are not offered at all. Server only.
 */
import { NETWORK } from "@cardano/network";
import { SITE_URL } from "@cardano/site";
import { decodeCardanoTransaction } from "@x402/cardano";
import { ExactCardanoScheme as CardanoFacilitatorScheme } from "@x402/cardano/exact/facilitator";
import { ExactCardanoScheme as CardanoServerScheme } from "@x402/cardano/exact/server";
import { x402Facilitator } from "@x402/core/facilitator";
import { HTTPFacilitatorClient, x402ResourceServer, type FacilitatorClient } from "@x402/core/server";
import type { SupportedResponse } from "@x402/core/types";
import { createPaymentWrapper, extractPaymentFromMeta, type MCPToolCallback } from "@x402/mcp";
import { promises as fs } from "node:fs";
import path from "node:path";
import { koiosFacilitatorSigner } from "./koiosSigner";

/** The x402 name of the network the site runs on, `cardano:mainnet` live */
export const X402_NETWORK = `cardano:${NETWORK.name}` as const;

/** One ADA: about what an output must hold at least on Cardano, so a payment cannot be smaller. */
const DEFAULT_PRICE_LOVELACE = 1_000_000;

/** The chain has to hold the payment, a block is enough for an amount this small. */
const CONFIRMATIONS = 0;

export interface PaymentSettings {
  payTo: string;
  priceLovelace: number;
  /** Who checks and sends the payments: the facilitator, and the own Koios if there is none or it is down */
  facilitatorUrl?: string;
  koiosUrl?: string;
}

/** What the environment sets up for payments, null while the paid tools are off. */
export function paymentSettings(): PaymentSettings | null {
  const payTo = process.env.MCP_PAY_TO?.trim();
  const facilitatorUrl = process.env.X402_FACILITATOR_URL?.trim();
  const koiosUrl = process.env.X402_KOIOS_URL?.trim();
  if (!payTo || !(facilitatorUrl || koiosUrl)) return null;
  const price = Number(process.env.MCP_REPORT_PRICE_LOVELACE);
  return {
    payTo,
    priceLovelace: Number.isSafeInteger(price) && price >= DEFAULT_PRICE_LOVELACE ? price : DEFAULT_PRICE_LOVELACE,
    facilitatorUrl,
    koiosUrl,
  };
}

/** The facilitator logic of `@x402/cardano` in this process, asking the Koios API at `koiosUrl` about the chain. */
function ownFacilitator(koiosUrl: string): FacilitatorClient {
  const facilitator = new x402Facilitator().register(
    X402_NETWORK,
    new CardanoFacilitatorScheme(koiosFacilitatorSigner(koiosUrl, X402_NETWORK, NETWORK.slotZeroUnix), { confirmationTimeoutMs: 75_000 })
  );
  return {
    verify: (payload, requirements) => facilitator.verify(payload, requirements),
    settle: (payload, requirements) => facilitator.settle(payload, requirements),
    getSupported: async () => facilitator.getSupported() as SupportedResponse,
  };
}

// the routes of the site are built apart, the payment state has to be the same object for all of them
const shared = globalThis as {
  mcpResourceServer?: Promise<x402ResourceServer>;
  /** Payments of tool calls under way, by transaction id */
  mcpRunning?: Set<string>;
  mcpPaid?: Promise<Set<string>>;
};

async function initialized(client: FacilitatorClient) {
  const server = new x402ResourceServer(client).register(X402_NETWORK, new CardanoServerScheme());
  await server.initialize();
  return server;
}

/**
 * Set up once. A facilitator that cannot be reached at the start is replaced by the own one until the next restart;
 * with no way to check payments at all, the next call tries again.
 */
function resourceServer(settings: PaymentSettings) {
  shared.mcpResourceServer ??= (async () => {
    if (settings.facilitatorUrl) {
      try {
        return await initialized(new HTTPFacilitatorClient({ url: settings.facilitatorUrl }));
      } catch (error) {
        if (!settings.koiosUrl) throw error;
        console.error(`mcp: facilitator ${settings.facilitatorUrl} not reachable, payments are checked with the own Koios`, error);
      }
    }
    return initialized(ownFacilitator(settings.koiosUrl!));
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
