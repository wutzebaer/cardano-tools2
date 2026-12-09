import { addChangeOrThrow } from "@cardano/change";
import { getScriptFirstOutputs, getStatement, getTransactionMetadata, getUtxos } from "@cardano/dbsync";
import { GIFT_LABEL, giftMetadata, giftScriptHash, GiftTerms, giftTermsFromMetadata, messageFromMetadata, MIN_GIFT_LOVELACE } from "@cardano/giftScript";
import { bytesToHex, hexToBytes } from "@cardano/hex";
import { currentSlot } from "@cardano/network";
import { refreshProtocol } from "@cardano/protocolLoad";
import { reportTransaction } from "@cardano/txReport";
import { dataCost, rejectionReason, sendTransaction, TTL_SECONDS, txBuilderConfig, walletChangeAddress } from "@cardano/transaction";
import { messageLines } from "@cardano/txMessage";
import { WalletConnection } from "@cardano/types";
import {
  Address,
  AssetName,
  BaseAddress,
  BigNum,
  Credential,
  Ed25519KeyHash,
  EnterpriseAddress,
  FixedTransaction,
  MetadataJsonSchema,
  min_ada_for_output,
  MultiAsset,
  NativeScript,
  NativeScripts,
  PrivateKey,
  ScriptAny,
  ScriptHash,
  ScriptPubkey,
  TransactionBuilder,
  TransactionHash,
  TransactionInput,
  TransactionOutput,
  Value,
} from "@emurgo/cardano-serialization-lib-browser";

/** The submit API of the pool's own node, which takes transactions from a browser. A claim is signed by the link, not by a wallet. */
export const SUBMIT_URL = "https://submit.cardano-tools.io/api/submit/tx";

const MESSAGE_LABEL = "674";

export interface GiftToken {
  policyId: string;
  /** Asset name as hex */
  name: string;
  quantity: bigint;
}

/** A gift found on chain, still waiting at its address. */
export interface Gift {
  terms: GiftTerms;
  address: string;
  txHash: string;
  txIndex: number;
  lovelace: bigint;
  tokens: GiftToken[];
  message: string;
}

export const giftKey = (gift: Pick<Gift, "txHash" | "txIndex">) => `${gift.txHash}#${gift.txIndex}`;

/** `any [sig claimKey, sig senderKey]`: the link or the sender's wallet, at any time. */
export function giftNativeScript(terms: GiftTerms) {
  const either = NativeScripts.new();
  for (const keyHash of [terms.claimKeyHash, terms.senderKeyHash]) {
    either.add(NativeScript.new_script_pubkey(ScriptPubkey.new(Ed25519KeyHash.from_hex(keyHash))));
  }
  return NativeScript.new_script_any(ScriptAny.new(either));
}

/** The address of a gift: its script, and the sender's stake key so the gift keeps counting for his delegation until it is claimed. */
export function giftAddress(terms: GiftTerms, networkId: number) {
  const payment = Credential.from_scripthash(giftNativeScript(terms).hash());
  return terms.stakeKeyHash
    ? BaseAddress.new(networkId, payment, Credential.from_keyhash(Ed25519KeyHash.from_hex(terms.stakeKeyHash))).to_address()
    : EnterpriseAddress.new(networkId, payment).to_address();
}

/** A new claim key, made from the browser's random numbers. Only its 32 bytes go into the link. */
export function newClaimSecret() {
  return crypto.getRandomValues(new Uint8Array(32));
}

const claimKey = (secret: Uint8Array) => PrivateKey.from_normal_bytes(secret);

export const claimKeyHash = (secret: Uint8Array) => claimKey(secret).to_public().hash().to_hex();

/**
 * Sends ADA to the gift's address, with the terms and the message in the metadata. The sender's key is the wallet key
 * that can take it back, the change goes back to that key's address so there is an input of it for the take back.
 */
export async function createGift(connection: WalletConnection, senderKeyHash: string, secret: Uint8Array, lovelace: bigint, tokens: GiftToken[], message: string) {
  const changeAddress = await walletChangeAddress(connection);
  const stakeKeyHash = BaseAddress.from_address(changeAddress)?.stake_cred().to_keyhash()?.to_hex() ?? null;
  const terms: GiftTerms = { claimKeyHash: claimKeyHash(secret), senderKeyHash, stakeKeyHash };
  const address = giftAddress(terms, changeAddress.network_id());
  return sendTransaction(
    connection,
    (txBuilder) => {
      txBuilder.add_output(TransactionOutput.new(address, giftValue({ lovelace, tokens })));
      txBuilder.add_json_metadatum_with_schema(BigNum.from_str(`${GIFT_LABEL}`), JSON.stringify(giftMetadata(terms)), MetadataJsonSchema.NoConversions);
      const lines = messageLines(message);
      if (lines.length > 0) {
        txBuilder.add_json_metadatum_with_schema(BigNum.from_str(MESSAGE_LABEL), JSON.stringify({ msg: lines }), MetadataJsonSchema.NoConversions);
      }
    },
    { signerKeyHash: senderKeyHash }
  );
}

type UtxoRows = Awaited<ReturnType<typeof getUtxos>>;

/** The outputs of the rows that lie at this address, ADA and tokens together. */
function outputsAt(rows: UtxoRows, address: string, txHash?: string) {
  const outputs = new Map<string, { txHash: string; txIndex: number; lovelace: bigint; tokens: GiftToken[] }>();
  for (const row of rows) {
    if (row.owningAddress !== address || (txHash && row.txHash !== txHash)) continue;
    const key = `${row.txHash}#${row.txIndex}`;
    const output = outputs.get(key) ?? { txHash: row.txHash, txIndex: row.txIndex, lovelace: 0n, tokens: [] };
    if (row.maPolicyId) {
      output.tokens.push({ policyId: row.maPolicyId, name: row.maName ?? "", quantity: BigInt(row.value) });
    } else {
      output.lovelace = BigInt(row.value);
    }
    outputs.set(key, output);
  }
  return [...outputs.values()];
}

/** What a gift link leads to. */
export type LoadedGift =
  | { state: "waiting"; gift: Gift }
  /** Claimed, or taken back by the sender: what it held, if the chain index still tells */
  | { state: "gone"; message: string; lovelace?: bigint; tokens: GiftToken[]; goneAt?: string }
  /** The funding transaction is not on chain (yet), or the link does not belong to it */
  | { state: "unknown" };

/** Finds the gift of a link on chain. */
export async function loadGift(secret: Uint8Array, txHash: string, networkId: number): Promise<LoadedGift> {
  const metadata = await getTransactionMetadata(txHash).catch(() => null);
  const keyHash = claimKeyHash(secret);
  const terms = giftTermsFromMetadata(metadata).find((candidate) => candidate.claimKeyHash === keyHash);
  if (!terms) return { state: "unknown" };
  const message = messageFromMetadata(metadata);
  const address = giftAddress(terms, networkId).to_bech32();
  const [output] = outputsAt(await getUtxos(address), address, txHash);
  if (output) return { state: "waiting", gift: { terms, address, ...output, message } };
  // the output is spent: the funding transaction still tells what was in it, the statement of the address when it went
  const [rows, statement] = await Promise.all([getScriptFirstOutputs(giftScriptHash(terms)).catch(() => []), getStatement(address).catch(() => [])]);
  const held = rows.filter((row) => row.txHash === txHash);
  const ada = held.find((row) => !row.maPolicyId);
  return {
    state: "gone",
    message,
    lovelace: ada ? BigInt(ada.value) : undefined,
    tokens: held.flatMap((row) => (row.maPolicyId ? [{ policyId: row.maPolicyId, name: row.maName ?? "", quantity: BigInt(row.value) }] : [])),
    // the statement comes latest first, the transaction that spent the gift is the one that took ADA out
    goneAt: statement.find((row) => row.out > 0)?.timestamp,
  };
}

function giftValue(gift: Pick<Gift, "lovelace" | "tokens">) {
  const value = Value.new(BigNum.from_str(`${gift.lovelace}`));
  if (gift.tokens.length > 0) {
    const multiAsset = MultiAsset.new();
    for (const token of gift.tokens) {
      multiAsset.set_asset(ScriptHash.from_hex(token.policyId), AssetName.new(hexToBytes(token.name)), BigNum.from_str(`${token.quantity}`));
    }
    value.set_multiasset(multiAsset);
  }
  return value;
}

/** Kept in a gift on top of what its output needs, so the claim can pay its fee and still hand the tokens on. */
const CLAIM_FEE_RESERVE = 300_000n;

/**
 * Least ADA a gift with these tokens holds: what the output needs at the least, with room for the fee of the claim,
 * and never below the minimum of a gift of ADA alone.
 */
export function minGiftLovelace(changeAddress: Address, tokens: GiftToken[]) {
  if (tokens.length === 0) return MIN_GIFT_LOVELACE;
  const stakeKeyHash = BaseAddress.from_address(changeAddress)?.stake_cred().to_keyhash()?.to_hex() ?? null;
  // any keys give an address of the same size, and so the same minimum
  const placeholder = "00".repeat(28);
  const address = giftAddress({ claimKeyHash: placeholder, senderKeyHash: placeholder, stakeKeyHash }, changeAddress.network_id());
  const needed = BigInt(min_ada_for_output(TransactionOutput.new(address, giftValue({ lovelace: 1_000_000n, tokens })), dataCost()).to_str()) + CLAIM_FEE_RESERVE;
  return needed > MIN_GIFT_LOVELACE ? needed : MIN_GIFT_LOVELACE;
}

const giftInput = (gift: Pick<Gift, "txHash" | "txIndex">) => TransactionInput.new(TransactionHash.from_hex(gift.txHash), gift.txIndex);

/** Lovelace that reach the recipient: the gift less the fee of claiming it. */
export async function claimAmount(gift: Gift, recipient: Address) {
  return BigInt(buildClaim(gift, recipient).body().outputs().get(0).amount().coin().to_str());
}

function buildClaim(gift: Gift, recipient: Address) {
  const txBuilder = TransactionBuilder.new(txBuilderConfig());
  txBuilder.set_ttl(currentSlot() + TTL_SECONDS);
  txBuilder.add_native_script_input(giftNativeScript(gift.terms), giftInput(gift), giftValue(gift));
  // everything goes to the recipient, the fee comes out of the gift
  addChangeOrThrow(txBuilder, recipient);
  return txBuilder.build_tx();
}

/**
 * Claims a gift to an address. The link's key signs, no wallet is asked, and the pool's node takes the transaction:
 * whoever has no wallet extension can claim to the address of a phone wallet.
 */
export async function claimGift(gift: Gift, secret: Uint8Array, recipient: Address) {
  await refreshProtocol();
  const tx = buildClaim(gift, recipient);
  const fixedTransaction = FixedTransaction.from_bytes(tx.to_bytes());
  fixedTransaction.sign_and_add_vkey_signature(claimKey(secret));
  const response = await fetch(SUBMIT_URL, { method: "POST", headers: { "Content-Type": "application/cbor" }, body: fixedTransaction.to_bytes().slice().buffer as ArrayBuffer });
  if (!response.ok) {
    const answer = await response.text();
    if (/BadInputsUTxO|All inputs are spent/.test(answer)) throw new Error("This gift has just been claimed or taken back.");
    throw new Error(rejectionReason(answer) ?? `The network refused the claim: ${answer.slice(0, 300)}`);
  }
  const txHash = fixedTransaction.transaction_hash().to_hex();
  reportTransaction(tx, txHash);
  return txHash;
}

/** Gifts made with this wallet that wait at their address: outputs under its stake key whose script is a gift of one of its keys. */
export async function findMyGifts(stakeAddress: string, keyHashes: string[]): Promise<Gift[]> {
  const rows = await getUtxos(stakeAddress);
  const scriptRows = rows.filter((row) => Address.from_bech32(row.owningAddress).payment_cred()?.to_scripthash() != null);
  const txHashes = [...new Set(scriptRows.map((row) => row.txHash))];
  const gifts: Gift[] = [];
  await Promise.all(
    txHashes.map(async (txHash) => {
      const metadata = await getTransactionMetadata(txHash).catch(() => null);
      for (const terms of giftTermsFromMetadata(metadata)) {
        if (!keyHashes.includes(terms.senderKeyHash)) continue;
        const scriptHash = giftScriptHash(terms);
        const addresses = new Set(
          scriptRows.filter((row) => row.txHash === txHash && Address.from_bech32(row.owningAddress).payment_cred()?.to_scripthash()?.to_hex() === scriptHash).map((row) => row.owningAddress)
        );
        for (const address of addresses) {
          for (const output of outputsAt(scriptRows, address, txHash)) {
            gifts.push({ terms, address, ...output, message: messageFromMetadata(metadata) });
          }
        }
      }
    })
  );
  return gifts.sort((a, b) => giftKey(a).localeCompare(giftKey(b)));
}

/** Takes an unclaimed gift back with the sender's wallet, for when the link is not at hand. */
export async function reclaimGift(connection: WalletConnection, gift: Gift) {
  return sendTransaction(
    connection,
    (txBuilder) => {
      txBuilder.add_native_script_input(giftNativeScript(gift.terms), giftInput(gift), giftValue(gift));
      txBuilder.add_required_signer(Ed25519KeyHash.from_hex(gift.terms.senderKeyHash));
    },
    { signerKeyHash: gift.terms.senderKeyHash }
  );
}

/** Links of gifts made in this browser, so the sender can copy them again. Keyed by funding transaction. */
const LINKS_KEY = "giftLinks";

export function rememberGiftSecret(txHash: string, secret: Uint8Array) {
  const links = JSON.parse(localStorage.getItem(LINKS_KEY) ?? "{}") as Record<string, string>;
  links[txHash] = bytesToHex(secret);
  localStorage.setItem(LINKS_KEY, JSON.stringify(links));
}

export function rememberedGiftSecret(txHash: string): Uint8Array | null {
  const hex = (JSON.parse(localStorage.getItem(LINKS_KEY) ?? "{}") as Record<string, string>)[txHash];
  return hex ? hexToBytes(hex) : null;
}
