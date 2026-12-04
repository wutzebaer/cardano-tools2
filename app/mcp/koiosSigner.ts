/**
 * The chain lookups an x402 payment needs, answered by the Koios API on this site's own cardano-db-sync and its
 * submit API. With it the site checks and settles a payment itself, without a facilitator run by somebody else:
 * the facilitator logic of `@x402/cardano` runs inside the server and only asks this signer about the chain.
 * Server only.
 */
import type { CardanoProtocolParameters, CardanoSettlementEvidence, CardanoSubmissionResult, CardanoUtxoSnapshot, FacilitatorCardanoSigner } from "@x402/cardano";
import { addressCredentials, decodeCardanoTransactionBytes, normalizeCardanoNetwork, parseUtxoRef } from "@x402/cardano";

const TIMEOUT_MS = 15_000;

/** Protocol parameters change only by governance, an hour is fresh enough. */
const PARAMETERS_MS = 3_600_000;

/** The node refused the transaction: it never reaches the chain, sending it again changes nothing. */
class SubmissionRejected extends Error {}

interface KoiosUtxo {
  address: string;
  value: string;
  is_spent?: boolean;
  asset_list?: { policy_id: string; asset_name: string | null; quantity: string }[] | null;
}

/** Key hash of the payment part of an address, undefined for a script or an address that is no Shelley address. */
function paymentKeyHash(address: string) {
  try {
    const payment = addressCredentials(address).payment;
    return payment.isScript ? undefined : payment.hash.toLowerCase();
  } catch {
    return undefined;
  }
}

/** `slotZeroUnix`: the unix time slot 0 would have had at one slot per second, see `NETWORK` */
export function koiosFacilitatorSigner(baseUrl: string, network: string, slotZeroUnix: number): FacilitatorCardanoSigner {
  const base = baseUrl.replace(/\/$/, "");
  let parameters: { value: CardanoProtocolParameters; at: number } | null = null;

  const assertNetwork = (asked: string) => {
    if (normalizeCardanoNetwork(asked) !== normalizeCardanoNetwork(network)) throw new Error(`Signer for ${network}, asked about ${asked}`);
  };

  async function post<T>(path: string, body: unknown): Promise<T> {
    const response = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Koios ${path}: ${response.status}`);
    return (await response.json()) as T;
  }

  return {
    getAddresses: () => [],

    async getUtxo(ref: string, asked: string): Promise<CardanoUtxoSnapshot> {
      assertNetwork(asked);
      const { txHash, index } = parseUtxoRef(ref);
      const [utxo] = await post<KoiosUtxo[]>("/utxo_info", { _utxo_refs: [`${txHash}#${index}`], _extended: true });
      if (!utxo) return { exists: false };
      const keyHash = paymentKeyHash(utxo.address);
      const owner = { address: utxo.address, ...(keyHash ? { paymentKeyHash: keyHash } : {}) };
      if (utxo.is_spent) return { exists: false, ...owner };
      const assets: Record<string, bigint> = {};
      for (const asset of utxo.asset_list ?? []) assets[`${asset.policy_id}.${(asset.asset_name ?? "").toLowerCase()}`] = BigInt(asset.quantity);
      return { exists: true, ...owner, coin: BigInt(utxo.value), assets };
    },

    async getCurrentSlot(asked: string) {
      assertNetwork(asked);
      // one slot per second since the Shelley era
      return BigInt(Math.floor(Date.now() / 1000) - slotZeroUnix);
    },

    async submitTransaction(signedTransactionBase64: string, asked: string): Promise<CardanoSubmissionResult> {
      assertNetwork(asked);
      const response = await fetch(`${base}/submittx`, {
        method: "POST",
        headers: { "content-type": "application/cbor" },
        body: new Uint8Array(decodeCardanoTransactionBytes(signedTransactionBase64)),
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const text = await response.text();
      if (response.status === 400) throw new SubmissionRejected(`The node refused the transaction: ${text.slice(0, 500)}`);
      if (!response.ok) throw new Error(`Koios submittx: ${response.status}`);
      const txHash = String(JSON.parse(text)).toLowerCase();
      if (!/^[0-9a-f]{64}$/.test(txHash)) throw new Error(`Koios submittx answered ${text.slice(0, 200)}`);
      // the scheme waits for the confirmations itself, through getTransactionEvidence
      return { txHash, status: "mempool" };
    },

    isDefinitiveSubmissionRejection: (error: unknown) => error instanceof SubmissionRejected,

    async getTransactionEvidence(txHash: string, asked: string): Promise<CardanoSettlementEvidence> {
      assertNetwork(asked);
      const [status] = await post<{ tx_hash: string; num_confirmations: number | null }[]>("/tx_status", { _tx_hashes: [txHash] });
      const count = status?.num_confirmations;
      // Koios counts the block that holds the transaction as a confirmation, x402 only the blocks after it
      return count == null ? { status: "unknown", confirmations: 0 } : { status: "confirmed", confirmations: Math.max(0, count - 1) };
    },

    async getProtocolParameters(asked: string): Promise<CardanoProtocolParameters> {
      assertNetwork(asked);
      if (!parameters || Date.now() - parameters.at > PARAMETERS_MS) {
        const response = await fetch(`${base}/epoch_params?limit=1&order=epoch_no.desc&select=min_fee_a,min_fee_b,coins_per_utxo_size`, {
          cache: "no-store",
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) throw new Error(`Koios epoch_params: ${response.status}`);
        const [row] = (await response.json()) as { min_fee_a: number; min_fee_b: number; coins_per_utxo_size: string }[];
        parameters = {
          value: { coinsPerUtxoByte: BigInt(row.coins_per_utxo_size), minFeeCoefficient: BigInt(row.min_fee_a), minFeeConstant: BigInt(row.min_fee_b) },
          at: Date.now(),
        };
      }
      return parameters.value;
    },
  };
}
