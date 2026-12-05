"use client";

import { currentSlot, explorerTxUrl } from "@cardano/network";
import { buildTransaction } from "@cardano/transaction";
import ConnectWallet from "@components/ConnectWallet";
import { inputClass } from "@components/ui";
import { ConnectedWallet } from "@components/useWallet";
import { Address, BigNum, FixedTransaction, TransactionOutput, TransactionWitnessSet, Value } from "@emurgo/cardano-serialization-lib-browser";
import { useState } from "react";

interface Requirements {
  scheme: string;
  network: string;
  amount: string;
  asset: string;
  payTo: string;
  maxTimeoutSeconds: number;
  extra?: Record<string, unknown>;
}

interface PaymentRequired {
  x402Version: number;
  resource: unknown;
  accepts: Requirements[];
}

interface ToolResult {
  content?: { type: string; text?: string }[];
  structuredContent?: PaymentRequired;
  isError?: boolean;
  _meta?: Record<string, unknown>;
}

let rpcId = 0;

/** One call of the paid tool over the MCP endpoint of this site, as an agent makes it. */
async function callTool(args: Record<string, unknown>, meta?: Record<string, unknown>): Promise<ToolResult> {
  const response = await fetch("/api/mcp", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method: "tools/call", params: { name: "staking_rewards_report", arguments: args, ...(meta ? { _meta: meta } : {}) } }),
  });
  const body = (await response.json()) as { result?: ToolResult; error?: { message: string } };
  if (body.error || !body.result) throw new Error(`HTTP ${response.status}: ${body.error?.message ?? "no result"}`);
  return body.result;
}

/**
 * Signs the payment the way an x402 client for Cardano does: a transaction paying the price, valid for less than
 * the time the server allows, with one of its own inputs as the nonce. It is signed, not sent: the server sends it.
 */
async function signPayment(wallet: ConnectedWallet, accepted: Requirements) {
  const tx = await buildTransaction(wallet.connection, (txBuilder) => {
    // a minute less than allowed, for clocks that are a little off
    txBuilder.set_ttl(currentSlot() + accepted.maxTimeoutSeconds - 60);
    txBuilder.add_output(TransactionOutput.new(Address.from_bech32(accepted.payTo), Value.new(BigNum.from_str(accepted.amount))));
  });
  const signed = FixedTransaction.from_bytes(tx.to_bytes());
  const vkeys = TransactionWitnessSet.from_hex(await wallet.connection.signTx(tx.to_hex(), true)).vkeys();
  for (let i = 0; i < (vkeys?.len() ?? 0); i++) signed.add_vkey_witness(vkeys!.get(i));
  const input = tx.body().inputs().get(0);
  return { transaction: Buffer.from(signed.to_bytes()).toString("base64"), nonce: `${input.transaction_id().to_hex()}#${input.index()}` };
}

function Test({ wallet }: { wallet: ConnectedWallet }) {
  const [address, setAddress] = useState(wallet.stakeAddress);
  const [year, setYear] = useState(String(new Date().getUTCFullYear() - 1));
  const [required, setRequired] = useState<PaymentRequired | null>(null);
  const [log, setLog] = useState("");
  const [busy, setBusy] = useState(false);
  const say = (line: string) => setLog((text) => (text ? `${text}\n${line}` : line));
  const args = () => ({ address: address.trim(), year: Number(year), currency: "EUR" });

  async function run(step: () => Promise<void>) {
    setBusy(true);
    try {
      await step();
    } catch (error) {
      say(`Error: ${(error as Error).message ?? error}`);
    } finally {
      setBusy(false);
    }
  }

  const askPrice = () =>
    run(async () => {
      setLog("");
      const result = await callTool(args());
      const payment = result.structuredContent;
      if (!payment?.accepts?.length) {
        // without a price the tool answers right away
        say(`${result.isError ? "Error" : "No price: the tool is free right now. The report"}:\n${(result.content?.[0]?.text ?? "").slice(0, 6000)}`);
        return;
      }
      setRequired(payment);
      const accepted = payment.accepts[0];
      say(`Price: ${Number(accepted.amount) / 1e6} ADA to ${accepted.payTo} on ${accepted.network}`);
    });

  const pay = () =>
    run(async () => {
      const accepted = required!.accepts[0];
      if (!confirm(`This pays ${Number(accepted.amount) / 1e6} ADA and the network fee to ${accepted.payTo}. Continue?`)) return;
      const payload = await signPayment(wallet, accepted);
      say("Signed. Calling the tool with the payment and waiting for the block, this can take a minute or two…");
      const started = Date.now();
      const result = await callTool(args(), { "x402/payment": { x402Version: required!.x402Version, resource: required!.resource, accepted, payload } });
      const receipt = result._meta?.["x402/payment-response"] as { transaction?: string } | undefined;
      say(`Answer after ${Math.round((Date.now() - started) / 1000)} s${result.isError ? ", an error" : ""}.`);
      if (receipt) say(`Payment: ${JSON.stringify(receipt)}${receipt.transaction ? `\n${explorerTxUrl(receipt.transaction)}` : ""}`);
      say((result.content?.[0]?.text ?? "").slice(0, 6000));
      setRequired(null);
    });

  return (
    <div className="surface flex flex-col gap-3 p-4 sm:p-5 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-base-content/55">Address of the report (stake1…, addr1… or $handle)</span>
        <input className={inputClass} value={address} onChange={(event) => setAddress(event.target.value)} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-base-content/55">Year</span>
        <input className={inputClass} value={year} onChange={(event) => setYear(event.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-sm" disabled={busy} onClick={askPrice}>
          1. Ask for the price
        </button>
        <button className="btn btn-primary btn-sm" disabled={busy || !required} onClick={pay}>
          2. Sign and call (pays)
        </button>
      </div>
      {log ? <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-all rounded-field border border-line bg-base-300 p-3 font-mono text-[12px]">{log}</pre> : null}
    </div>
  );
}

export default function PaidReportTest() {
  return <ConnectWallet message="Connect the wallet that pays for the report.">{(wallet) => <Test wallet={wallet} />}</ConnectWallet>;
}
