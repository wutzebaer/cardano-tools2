/**
 * What counts as an address or an id before it goes into a request or a link. One place, so that two pages do not
 * disagree about the same thing. Imported by the tests: no path aliases in here.
 */

/** A stake address of mainnet or a testnet in bech32, as the chain data API takes it. */
export const isStakeAddress = (text: string) => /^stake(_test)?1[0-9a-z]{50,60}$/.test(text);

/**
 * A mainnet stake address, exact in length and alphabet. For the Telegram bot, which works on mainnet only and whose
 * links carry the address in a start parameter of at most 64 characters.
 */
export const isMainnetStakeAddress = (text: string) => /^stake1[02-9ac-hj-np-z]{53}$/.test(text);

/** The mainnet stake addresses within a longer text, e.g. a field with one address per line. */
export const MAINNET_STAKE_ADDRESSES = /stake1[0-9a-z]{50,}/g;

/** A payment address of mainnet or a testnet in bech32. Its length depends on what it carries. */
export const isPaymentAddress = (text: string) => /^addr(_test)?1[0-9a-z]{50,}$/.test(text);

export const isPoolId = (text: string) => /^pool1[a-z0-9]{51}$/.test(text);

export const isDrepId = (text: string) => /^drep1[0-9a-z]{40,}$/.test(text);

/** A policy id: the 28 bytes of a script hash in lower-case hex. */
export const isPolicyId = (text: string) => /^[0-9a-f]{56}$/.test(text);

/** An asset name, or the start of one, in lower-case hex: 1 to 32 bytes. */
export const isAssetNameHex = (text: string) => /^([0-9a-f]{2}){1,32}$/.test(text);

/** A transaction hash in lower-case hex, as the chain data and the wallets write it. */
export const isTxHash = (text: string) => /^[0-9a-f]{64}$/.test(text);

/**
 * Whether a value may stand as one part of the path of a request to the chain data API: an address, a hash, a
 * fingerprint, a handle or a number. Nothing that could end the part or leave it: "/", "?" and "#" are out, and so are
 * "." and "..", which an address is resolved against even when they arrive percent-encoded.
 */
export const isPathPart = (value: unknown) => (typeof value === "number" ? Number.isSafeInteger(value) : typeof value === "string" && /^[A-Za-z0-9_.$@-]{1,200}$/.test(value) && !/^\.+$/.test(value));
