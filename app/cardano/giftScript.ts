/**
 * The script of a gift link and the link itself, no wallet or serialization library involved. Imported by the tests: no path aliases in here.
 *
 * A gift is the native script `any [sig claimKey, sig senderKey]`: whoever has the link holds the claim key and can
 * take the ADA, the sender's wallet can take it back, both at any time. A date before which the sender could not take
 * it back would protect nobody: the sender knows the link and could claim it himself. The claim key is made in the
 * sender's browser and only ever travels inside the link, after the `#`, which browsers send to no server. The
 * funding transaction names both keys in its metadata, so the gift is found again from the link alone and the sender
 * finds the gifts made with his wallet on chain.
 */
import { blake2b } from "@noble/hashes/blake2.js";

/** Metadata label of a funding transaction, its value is `{"gift": {c, s, k?}}`. */
export const GIFT_LABEL = 1416;

/** Least a gift holds: the minimum of an output plus the fee of claiming, which the gift pays itself. */
export const MIN_GIFT_LOVELACE = 2_000_000n;

/** The keys that make the script of a gift. */
export interface GiftTerms {
  /** Hash of the key in the link */
  claimKeyHash: string;
  /** Hash of the sender's wallet key that can take the gift back */
  senderKeyHash: string;
  /** Stake key hash of the gift's address, the sender's, so the gift keeps counting for his delegation */
  stakeKeyHash?: string | null;
}

const isKeyHash = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{56}$/.test(value);

export function giftMetadata(terms: GiftTerms) {
  return { gift: { c: terms.claimKeyHash, s: terms.senderKeyHash, ...(terms.stakeKeyHash ? { k: terms.stakeKeyHash } : {}) } };
}

/** The terms of the gifts a transaction names, given as the array of its metadata values. */
export function giftTermsFromMetadata(metadataJson: string | null | undefined): GiftTerms[] {
  let values: unknown;
  try {
    values = JSON.parse(metadataJson || "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(values)) return [];
  return values.flatMap((value) => {
    const gift = value != null && typeof value === "object" ? (value as Record<string, unknown>).gift : undefined;
    if (gift == null || typeof gift !== "object") return [];
    const { c, s, k } = gift as Record<string, unknown>;
    if (!isKeyHash(c) || !isKeyHash(s)) return [];
    if (k != null && !isKeyHash(k)) return [];
    return [{ claimKeyHash: c, senderKeyHash: s, stakeKeyHash: k ?? null }];
  });
}

/** The CIP-20 message of a transaction, given as the array of its metadata values; empty if it has none. */
export function messageFromMetadata(metadataJson: string | null | undefined): string {
  let values: unknown;
  try {
    values = JSON.parse(metadataJson || "[]");
  } catch {
    return "";
  }
  if (!Array.isArray(values)) return "";
  for (const value of values) {
    const msg = value != null && typeof value === "object" ? (value as Record<string, unknown>).msg : undefined;
    if (Array.isArray(msg) && msg.every((line) => typeof line === "string")) return msg.join("\n");
  }
  return "";
}

function hexBytes(hex: string) {
  if (!isKeyHash(hex)) throw new Error("A key hash has 28 bytes");
  const bytes: number[] = [];
  for (let i = 0; i < hex.length; i += 2) bytes.push(parseInt(hex.slice(i, i + 2), 16));
  return bytes;
}

type ScriptKeys = Pick<GiftTerms, "claimKeyHash" | "senderKeyHash">;

/** CBOR of the script `any [sig claimKey, sig senderKey]`. */
export function giftScriptCbor(terms: ScriptKeys) {
  const sig = (keyHash: string) => [0x82, 0x00, 0x58, 0x1c, ...hexBytes(keyHash)];
  // [2, [[0, claim], [0, sender]]]
  return Uint8Array.from([0x82, 0x02, 0x82, ...sig(terms.claimKeyHash), ...sig(terms.senderKeyHash)]);
}

/** Hash of the script, the payment credential of the gift's address: blake2b-224 over a zero byte and the script's CBOR. */
export function giftScriptHash(terms: ScriptKeys) {
  const hash = blake2b(Uint8Array.from([0x00, ...giftScriptCbor(terms)]), { dkLen: 28 });
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The script as cardano-cli reads it, for whoever wants to spend without this site. */
export const giftScriptJson = (terms: ScriptKeys) => ({
  type: "any",
  scripts: [
    { type: "sig", keyHash: terms.claimKeyHash },
    { type: "sig", keyHash: terms.senderKeyHash },
  ],
});

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(binary, (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

/** What the link carries after its `#`: the claim key and the transaction that funded the gift. */
export interface GiftLink {
  /** The 32 bytes of the claim key's private key */
  secret: Uint8Array;
  txHash: string;
}

export const giftFragment = (link: GiftLink) => `${toBase64Url(link.secret)}.${link.txHash}`;

/** Reads the part after the `#`, null if it is not a gift link. */
export function parseGiftFragment(fragment: string): GiftLink | null {
  const [secretText, txHash, ...rest] = fragment.replace(/^#/, "").split(".");
  if (rest.length > 0 || !secretText || !txHash || !/^[0-9a-f]{64}$/.test(txHash)) return null;
  const secret = fromBase64Url(secretText);
  return secret?.length === 32 ? { secret, txHash } : null;
}

/** Why a gift of this many lovelace cannot be made, undefined if it can. */
export function giftAmountError(lovelace: bigint, available?: bigint) {
  if (lovelace < MIN_GIFT_LOVELACE) return `At least ${Number(MIN_GIFT_LOVELACE) / 1e6} ₳, the claim pays its fee from the gift`;
  return available != null && lovelace > available ? "More than in wallet" : undefined;
}
