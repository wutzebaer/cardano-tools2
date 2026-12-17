/**
 * An entry for the Cardano Token Registry (CIP-26), signed as its tool token-metadata-creator signs it: each property
 * carries a signature of the policy's key over a digest of the token, the property's name, its value and its sequence
 * number. The registry checks these against the policy script, so only the key of the policy can make them. A browser
 * wallet cannot: it only signs messages wrapped in COSE (CIP-30), never a bare digest. Imported by the tests: no path aliases.
 */
import { blake2b } from "@noble/hashes/blake2.js";

/** The registry's repository; a new entry is one file in its mappings folder. */
export const REGISTRY_REPO = "https://github.com/cardano-foundation/cardano-token-registry";
/** Where GitHub uploads a file into the mappings folder, through a fork of the user's own. */
export const REGISTRY_UPLOAD_URL = `${REGISTRY_REPO}/upload/master/mappings`;
/** The registry takes a logo as a PNG of at most this many bytes. */
export const REGISTRY_LOGO_MAX_BYTES = 64_000;

export interface RegistryFields {
  name: string;
  description: string;
  ticker?: string;
  url?: string;
  decimals?: number;
  /** The PNG file itself. */
  logo?: Uint8Array;
}

/** A signature of the policy's key: both in hex, the key as its 32 bytes. */
export interface RegistrySignature {
  publicKey: string;
  signature: string;
}

type Property = keyof RegistryFields;

const utf8 = new TextEncoder();

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** The head of a CBOR item: its major type and its length or value, in the shortest form. */
function cborHead(major: number, value: number): Uint8Array {
  const type = major << 5;
  if (value < 24) return Uint8Array.of(type | value);
  if (value < 0x100) return Uint8Array.of(type | 24, value);
  if (value < 0x10000) return Uint8Array.of(type | 25, value >> 8, value & 0xff);
  return Uint8Array.of(type | 26, (value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff);
}

const concat = (...parts: Uint8Array[]) => {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    all.set(part, offset);
    offset += part.length;
  }
  return all;
};

const cborText = (text: string) => {
  const bytes = utf8.encode(text);
  return concat(cborHead(3, bytes.length), bytes);
};
const cborBytes = (bytes: Uint8Array) => concat(cborHead(2, bytes.length), bytes);
const cborUnsigned = (value: number) => cborHead(0, value);

const hash = (bytes: Uint8Array) => blake2b(bytes, { dkLen: 32 });

/** A value as the tool encodes it before hashing: text as a CBOR string, decimals as a number, the logo as bytes. */
function cborValue(property: Property, value: string | number | Uint8Array): Uint8Array {
  if (property === "decimals") return cborUnsigned(value as number);
  if (property === "logo") return cborBytes(value as Uint8Array);
  return cborText(value as string);
}

/** What the key signs for one property: blake2b-256 over the hashes of the subject, the property's name, its value and the sequence number. */
export function attestationDigest(subject: string, property: Property, value: string | number | Uint8Array, sequenceNumber = 0): Uint8Array {
  return hash(concat(hash(cborText(subject)), hash(cborText(property)), hash(cborValue(property, value)), hash(cborUnsigned(sequenceNumber))));
}

/** Problems that keep the registry from taking the entry, by field. Empty when there are none. */
export function registryFieldErrors(fields: RegistryFields): Partial<Record<Property, string>> {
  const errors: Partial<Record<Property, string>> = {};
  const name = fields.name.trim();
  const description = fields.description.trim();
  if (!name) errors.name = "The name is needed";
  else if (name.length > 50) errors.name = "At most 50 characters";
  if (!description) errors.description = "The description is needed";
  else if (description.length > 500) errors.description = "At most 500 characters";
  const ticker = fields.ticker?.trim();
  if (ticker && (ticker.length < 2 || ticker.length > 9)) errors.ticker = "2 to 9 characters";
  const url = fields.url?.trim();
  if (url && (!/^https:\/\/[^\s]+$/.test(url) || url.length > 250)) errors.url = "A web address that starts with https://";
  if (fields.decimals !== undefined && (!Number.isInteger(fields.decimals) || fields.decimals < 0 || fields.decimals > 255)) errors.decimals = "A whole number from 0 to 255";
  if (fields.logo) {
    const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (!png.every((byte, i) => fields.logo![i] === byte)) errors.logo = "The logo has to be a PNG";
    else if (fields.logo.length > REGISTRY_LOGO_MAX_BYTES) errors.logo = `The logo may have at most ${REGISTRY_LOGO_MAX_BYTES / 1000} KB`;
  }
  return errors;
}

/**
 * The registry entry of a token: its file, as the JSON the registry expects. Every property is signed by `sign`, which
 * gets the digest to sign and returns the policy key's signature. `policyCbor` is the policy script, in hex.
 */
export function registryEntry(subject: string, policyCbor: string, fields: RegistryFields, sign: (digest: Uint8Array) => RegistrySignature): Record<string, unknown> {
  const entry: Record<string, unknown> = { subject, policy: policyCbor };
  const add = (property: Property, value: string | number | Uint8Array | undefined) => {
    if (value === undefined || value === "") return;
    const json = value instanceof Uint8Array ? btoa(String.fromCharCode(...value)) : value;
    entry[property] = { sequenceNumber: 0, value: json, signatures: [sign(attestationDigest(subject, property, value))] };
  };
  add("name", fields.name.trim());
  add("description", fields.description.trim());
  add("ticker", fields.ticker?.trim());
  add("url", fields.url?.trim());
  add("decimals", fields.decimals);
  add("logo", fields.logo);
  return entry;
}

/** The file's name in the mappings folder: the subject, in lower case. */
export const registryFileName = (subject: string) => `${subject.toLowerCase()}.json`;

export { toHex as registryHex };
