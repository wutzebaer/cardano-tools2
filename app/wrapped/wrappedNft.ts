"use server";

import { answer, Answer, UserError } from "@cardano/answer";
import { addChangeOrThrow } from "@cardano/change";
import { cip25Metadata } from "@cardano/metadata";
import { unixToSlot } from "@cardano/network";
import { protocol } from "@cardano/protocol";
import { refreshProtocol } from "@cardano/protocolLoad";
import { MintToken } from "@cardano/types";
import {
  Address,
  AssetName,
  BaseAddress,
  BigNum,
  CoinSelectionStrategyCIP2,
  DataCost,
  Ed25519KeyHash,
  FixedTransaction,
  Int,
  LinearFee,
  MetadataJsonSchema,
  MintBuilder,
  MintWitness,
  MultiAsset,
  NativeScript,
  NativeScripts,
  NativeScriptSource,
  PrivateKey,
  RewardAddress,
  ScriptAll,
  ScriptPubkey,
  TimelockExpiry,
  TransactionBuilder,
  TransactionBuilderConfigBuilder,
  TransactionOutputBuilder,
  TransactionUnspentOutput,
  TransactionUnspentOutputs,
} from "@emurgo/cardano-serialization-lib-nodejs";
import { chainJson } from "@cardano/chain";
import { getPolicyCollection, getTokenDetails } from "@cardano/dbsync";
import fs from "node:fs/promises";
import path from "node:path";
import { uploadToIpfs } from "../mint/uploadToIpfs";
import { coverImage, coverImageCyan, MINT_LOOK, nftImage, nftImageCyan } from "./nftImage";
import { policyRegistration, REGISTRATION_LABEL } from "@cardano/registration";
import { loadWrapped, Wrapped, wrappedYear } from "./wrappedLogic";

/**
 * Cardano Wrapped as an NFT under the official policy of Cardano Tools. The server builds the whole mint and signs
 * it with the policy key, the visitor only adds the signature of their wallet: changing a byte of the transaction
 * breaks the server's signature, so nobody can mint a Wrapped with made-up numbers. One NFT per stake address and
 * year, sent to an address of that stake key, with the metadata fixed in the mint (CIP-25). The policy locks after
 * January of the following year, so the collection of a year is closed for good.
 */

const CIP25_LABEL = 721;
const TTL_SECONDS = 60 * 10;
/** More inputs than a mint needs; a wallet with more offers them in pieces anyway */
const MAX_UTXOS = 300;

/** IPFS hashes of images already stored, by address and title: the same picture is not uploaded twice. */
const stored = new Map<string, string>();
/**
 * The last mint built per stake address while it can still go on chain. Asked again, e.g. after the wallet was
 * closed without signing, the same transaction comes back: it spends the same inputs, so only one of them can ever
 * be minted, and nobody has to wait.
 */
const pending = new Map<string, { txHex: string; changeAddress: string; validUntil: number }>();

function policyKey() {
  const hex = process.env.WRAPPED_POLICY_KEY ?? "";
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new UserError("Minting Cardano Wrapped is not set up on this server yet.");
  return PrivateKey.from_normal_bytes(Buffer.from(hex, "hex"));
}

/** Slot from which the policy of a year mints no more: February 1st of the next year, UTC */
const lockSlot = (year: number) => unixToSlot(Date.UTC(year + 1, 1, 1) / 1000);

/** Keys of earlier test policies (WRAPPED_RETIRED_KEYS, comma separated hex): they only ever burn, never mint */
function retiredKeys() {
  return (process.env.WRAPPED_RETIRED_KEYS ?? "")
    .split(",")
    .map((hex) => hex.trim())
    .filter((hex) => /^[0-9a-f]{64}$/i.test(hex))
    .map((hex) => PrivateKey.from_normal_bytes(Buffer.from(hex, "hex")));
}

function policyScript(year: number, key = policyKey()) {
  const scripts = NativeScripts.new();
  scripts.add(NativeScript.new_script_pubkey(ScriptPubkey.new(key.to_public().hash())));
  scripts.add(NativeScript.new_timelock_expiry(TimelockExpiry.new_timelockexpiry(BigNum.from_str(`${lockSlot(year)}`))));
  return NativeScript.new_script_all(ScriptAll.new(scripts));
}

function stakeKeyHash(stakeAddress: string) {
  const credential = RewardAddress.from_address(Address.from_bech32(stakeAddress))?.payment_cred();
  const hash = credential?.to_keyhash() ?? credential?.to_scripthash();
  if (!hash) throw new UserError("This address has no stake key.");
  return hash.to_hex();
}

/** Asset name of the NFT with a number, e.g. CardanoWrapped2026_0007 */
const assetNameOf = (year: number, number: number) => `CardanoWrapped${year}_${String(number).padStart(4, "0")}`;

// in the data directory of the server, next to the statistics: the number each stake key got, per policy
const NUMBERS_FILE = path.join(process.env.ALERTS_DIR || "/data", "wrapped-numbers.json");
type Numbers = Record<string, Record<string, number>>;
let numbers: Promise<Numbers> | undefined;
/** Numbers are given one after the other, so two mints at the same moment never get the same one */
let numbering: Promise<unknown> = Promise.resolve();

const loadNumbers = () =>
  (numbers ??= fs
    .readFile(NUMBERS_FILE, "utf8")
    .then((text) => JSON.parse(text) as Numbers)
    .catch((): Numbers => ({})));

/** The number a stake key already has under the policy, if any */
async function knownNumber(policyId: string, stakeHash: string) {
  return (await loadNumbers())[policyId]?.[stakeHash];
}

/**
 * The number of a stake key for the year: the one it got before, or the next free one. A number is free only if
 * no NFT with it is on chain, so even a lost file never hands out a number twice.
 */
function numberFor(year: number, stakeHash: string, policyId: string): Promise<number> {
  const next = numbering.then(async () => {
    const all = await loadNumbers();
    const ofYear = (all[policyId] ??= {});
    if (ofYear[stakeHash]) return ofYear[stakeHash];
    let number = Math.max(0, ...Object.values(ofYear)) + 1;
    while (await alreadyMinted(policyId, assetNameOf(year, number))) number++;
    ofYear[stakeHash] = number;
    const temporary = `${NUMBERS_FILE}.tmp`;
    await fs.writeFile(temporary, JSON.stringify(all));
    await fs.rename(temporary, NUMBERS_FILE);
    return number;
  });
  numbering = next.catch(() => undefined);
  return next;
}

async function tokenOf(input: string, number?: number): Promise<{ data: Wrapped; token: MintToken }> {
  const year = wrappedYear();
  const data = await loadWrapped(input, year);
  if ("error" in data) throw new UserError(data.error);

  // the picture with its number is only made for the mint, the preview shows the one without
  const key = `${data.stakeAddress}:${year}:${number ?? 0}:${data.persona.title}:${data.badges.join(",")}`;
  let hash = number ? stored.get(key) : "";
  if (number && !hash) {
    const picture = MINT_LOOK === "cyan" ? await nftImageCyan(data, number) : nftImage(data, number);
    const file = new File([await picture.arrayBuffer()], `cardano-wrapped-${year}.png`, { type: "image/png" });
    const uploaded = await uploadToIpfs(file);
    if (!uploaded.ok) throw new UserError(uploaded.error);
    hash = uploaded.value;
    stored.set(key, hash);
  }

  const properties = [
    { key: "year", value: String(year) },
    { key: "title", value: data.persona.title },
    { key: "badges", value: data.badges.join(", ") },
    { key: "address", value: data.name },
    // the handle can change hands, the stake address says for good whose year this is
    { key: "stake", value: data.stakeAddress },
    ...data.facts.slice(0, 5).map((fact) => ({ key: fact.label.toLowerCase(), value: fact.value })),
    { key: "minted by", value: "cardano-tools.io/wrapped" },
  ].filter((property) => property.value);
  return {
    data,
    token: {
      id: `wrapped-${year}`,
      standard: 222,
      assetName: number ? assetNameOf(year, number) : "",
      amount: "1",
      name: nftName(year, number, data.persona.title),
      description: data.persona.text,
      image: hash ? `ipfs://${hash}` : "",
      mediaType: "image/png",
      ticker: "",
      url: "",
      decimals: "",
      files: [],
      properties,
      extra: {},
    },
  };
}

async function alreadyMinted(policyId: string, assetName: string) {
  const assetHex = Buffer.from(assetName, "utf8").toString("hex");
  return getTokenDetails(policyId, assetHex)
    .then((details) => Boolean(details))
    .catch(() => false);
}

/**
 * How many of the token are out there: 0 once it is burned, so its owner may mint it again. Never from a cache, which
 * would allow a second mint right after the first one; throws when the API does not answer.
 */
async function supplyOf(policyId: string, assetName: string) {
  const assetHex = Buffer.from(assetName, "utf8").toString("hex");
  return (await chainJson<number>(`/token/${policyId}/${assetHex}/supply`)) ?? 0;
}

const nftName = (year: number, number: number | undefined, title: string) => `Cardano Wrapped ${year}${number ? ` #${String(number).padStart(4, "0")}` : ""}: ${title}`;

/** Whether the collection is set up: its royalty token with the name was minted first, as marketplaces want it */
async function collectionReady(policyId: string) {
  return (await getPolicyCollection(policyId)) != null;
}

function stakeKeyHashOrNull(stakeAddress: string) {
  try {
    return stakeKeyHash(stakeAddress);
  } catch {
    return null;
  }
}

/** Stake key of the pool's own address (MCP_PAY_TO): only its wallet sets up the collection */
function ownerStakeHash() {
  try {
    const stake = BaseAddress.from_address(Address.from_bech32(process.env.MCP_PAY_TO ?? ""))?.stake_cred();
    return stake?.to_keyhash()?.to_hex() ?? null;
  } catch {
    return null;
  }
}

const walletStakeHashOf = (changeAddress: Address) => {
  const stake = BaseAddress.from_address(changeAddress)?.stake_cred();
  return stake?.to_keyhash()?.to_hex() ?? stake?.to_scripthash()?.to_hex();
};

interface Minting {
  changeAddressHex: string;
  utxosHex: string[];
  ttl: number;
  script: NativeScript;
  name: AssetName;
  /** label and JSON of each metadatum, with the schema it is written in */
  metadata: { label: number; json: unknown; detailed?: boolean }[];
}

/** One token minted into the wallet, paid by the wallet, signed with the policy key: the wallet adds its signature. */
async function txConfig() {
  await refreshProtocol();
  const params = protocol();
  const config = TransactionBuilderConfigBuilder.new()
    .fee_algo(LinearFee.new(BigNum.from_str(`${params.minFeeA}`), BigNum.from_str(`${params.minFeeB}`)))
    .coins_per_utxo_byte(BigNum.from_str(`${params.coinsPerUtxoByte}`))
    .pool_deposit(BigNum.from_str(`${params.poolDeposit}`))
    .key_deposit(BigNum.from_str(`${params.keyDeposit}`))
    .max_value_size(params.maxValueSize)
    .max_tx_size(params.maxTxSize)
    .build();
  return { params, config };
}

async function buildAndSign({ changeAddressHex, utxosHex, ttl, script, name, metadata }: Minting) {
  const { params, config } = await txConfig();
  const changeAddress = Address.from_hex(changeAddressHex);
  const utxos = TransactionUnspentOutputs.new();
  for (const hex of utxosHex.slice(0, MAX_UTXOS)) utxos.add(TransactionUnspentOutput.from_hex(hex));
  const assets = MultiAsset.new();
  assets.set_asset(script.hash(), name, BigNum.one());

  let failure: unknown;
  for (const strategy of [CoinSelectionStrategyCIP2.RandomImproveMultiAsset, CoinSelectionStrategyCIP2.LargestFirstMultiAsset, "all" as const]) {
    try {
      const builder = TransactionBuilder.new(config);
      builder.set_ttl_bignum(BigNum.from_str(`${ttl}`));
      const mint = MintBuilder.new();
      mint.add_asset(MintWitness.new_native_script(NativeScriptSource.new(script)), name, Int.new_i32(1));
      builder.set_mint_builder(mint);
      for (const { label, json, detailed } of metadata) {
        builder.add_json_metadatum_with_schema(BigNum.from_str(`${label}`), JSON.stringify(json), detailed ? MetadataJsonSchema.DetailedSchema : MetadataJsonSchema.NoConversions);
      }
      builder.add_required_signer(Ed25519KeyHash.from_hex(policyKey().to_public().hash().to_hex()));
      builder.add_output(
        TransactionOutputBuilder.new()
          .with_address(changeAddress)
          .next()
          .with_asset_and_min_required_coin_by_utxo_cost(assets, DataCost.new_coins_per_byte(BigNum.from_str(`${params.coinsPerUtxoByte}`)))
          .build()
      );
      if (strategy === "all") {
        // the selections may leave too little for change: spending every UTxO leaves enough
        for (let i = 0; i < utxos.len(); i++) builder.add_regular_input(utxos.get(i).output().address(), utxos.get(i).input(), utxos.get(i).output().amount());
      } else {
        builder.add_inputs_from(utxos, strategy);
      }
      addChangeOrThrow(builder, changeAddress);
      const signed = FixedTransaction.from_bytes(builder.build_tx().to_bytes());
      signed.sign_and_add_vkey_signature(policyKey());
      return signed.to_hex();
    } catch (error) {
      failure ??= error;
    }
  }
  console.error("Wrapped mint could not be built", failure);
  throw new UserError("Your wallet holds too little ADA for the mint: it needs about 2 ADA.");
}

/**
 * The tokens of the retired test policies in the given UTxOs, with the key and script of their policy. With `own`, the
 * Wrapped of the current policy instead, so its owner can burn and mint it again; never the royalty token of the collection.
 */
function burnableHoldings(utxosHex: string[], year: number, own = false) {
  const keys = own ? [policyKey()] : retiredKeys();
  const policies = new Map(keys.map((key) => [policyScript(year, key).hash().to_hex(), { key, script: policyScript(year, key) }]));
  const holding: { utxo: TransactionUnspentOutput; policyId: string; name: AssetName; amount: BigNum }[] = [];
  for (const hex of utxosHex.slice(0, MAX_UTXOS)) {
    const utxo = TransactionUnspentOutput.from_hex(hex);
    const assets = utxo.output().amount().multiasset();
    const policyIds = assets?.keys();
    for (let i = 0; i < (policyIds?.len() ?? 0); i++) {
      const policy = policyIds!.get(i);
      if (!policies.has(policy.to_hex())) continue;
      const names = assets!.get(policy)!;
      const keys = names.keys();
      for (let j = 0; j < keys.len(); j++) {
        if (own && keys.get(j).name().length === 0) continue;
        holding.push({ utxo, policyId: policy.to_hex(), name: keys.get(j), amount: names.get(keys.get(j))! });
      }
    }
  }
  return { policies, holding };
}

/** How many test tokens of retired policies and Wrapped of the current one the wallet holds, so the page offers to burn them */
export async function burnableTokenCount(utxosHex: string[]): Promise<Answer<{ retired: number; own: number }>> {
  return answer(async () => {
    if (!Array.isArray(utxosHex)) return { retired: 0, own: 0 };
    const year = wrappedYear();
    return { retired: burnableHoldings(utxosHex, year).holding.length, own: burnableHoldings(utxosHex, year, true).holding.length };
  });
}

/**
 * Burns every token of the retired test policies the wallet holds, the server signs with their old keys. With `own`,
 * the Wrapped of the current policy instead, so its owner can mint it again with the numbers of today.
 */
export async function buildWrappedBurn(changeAddressHex: string, utxosHex: string[], own = false): Promise<Answer<string>> {
  return answer(async () => {
    const year = wrappedYear();
    const { policies, holding } = burnableHoldings(utxosHex, year, own);
    if (!holding.length) throw new UserError(own ? "This wallet holds no Wrapped to burn." : "This wallet holds no test tokens to burn.");
    // a mint built before is spent or stale once this burn is through
    pending.delete(walletStakeHashOf(Address.from_hex(changeAddressHex)) ?? "");
    const { config } = await txConfig();
    const changeAddress = Address.from_hex(changeAddressHex);
    const now = unixToSlot(Math.floor(Date.now() / 1000));

    const builder = TransactionBuilder.new(config);
    builder.set_ttl_bignum(BigNum.from_str(`${Math.min(now + TTL_SECONDS, lockSlot(year) - 1)}`));
    const mint = MintBuilder.new();
    const spent = new Set<string>();
    for (const { utxo, policyId, name, amount } of holding) {
      const { script } = policies.get(policyId)!;
      mint.add_asset(MintWitness.new_native_script(NativeScriptSource.new(script)), name, Int.new_negative(amount));
      const id = `${utxo.input().transaction_id().to_hex()}#${utxo.input().index()}`;
      if (!spent.has(id)) {
        spent.add(id);
        builder.add_regular_input(utxo.output().address(), utxo.input(), utxo.output().amount());
      }
    }
    builder.set_mint_builder(mint);
    const usedKeys = [...new Set(holding.map((held) => held.policyId))].map((policyId) => policies.get(policyId)!.key);
    for (const key of usedKeys) builder.add_required_signer(key.to_public().hash());
    // The token UTxOs hold too little ADA for change of their own: alone, the builder would turn what is left into the
    // fee. So the largest UTxO with only ADA (else the largest one) pays along and the rest comes back as change.
    const coinOf = (utxo: TransactionUnspentOutput) => BigInt(utxo.output().amount().coin().to_str());
    const onlyAda = (utxo: TransactionUnspentOutput) => !utxo.output().amount().multiasset()?.len();
    let extra: TransactionUnspentOutput | undefined;
    for (const hex of utxosHex.slice(0, MAX_UTXOS)) {
      const utxo = TransactionUnspentOutput.from_hex(hex);
      if (spent.has(`${utxo.input().transaction_id().to_hex()}#${utxo.input().index()}`)) continue;
      if (!extra || (onlyAda(utxo) && !onlyAda(extra)) || (onlyAda(utxo) === onlyAda(extra) && coinOf(utxo) > coinOf(extra))) extra = utxo;
    }
    if (!extra) throw new UserError("Burning needs a few ADA besides the test tokens in this wallet.");
    builder.add_regular_input(extra.output().address(), extra.input(), extra.output().amount());
    try {
      addChangeOrThrow(builder, changeAddress);
    } catch {
      throw new UserError("Burning needs a few ADA besides the test tokens in this wallet.");
    }
    const built = builder.build_tx();
    const signed = FixedTransaction.from_bytes(built.to_bytes());
    for (const key of usedKeys) signed.sign_and_add_vkey_signature(key);
    return signed.to_hex();
  });
}

const COLLECTION_DESCRIPTION = "Your year on Cardano in one picture, minted from the real numbers of the chain. One per address.";
/** CIP-27 wants the address in pieces of at most 64 characters */
const addressPieces = (address: string) => {
  const pieces = address.match(/.{1,64}/g) ?? [];
  return pieces.length === 1 ? pieces[0] : pieces;
};

/**
 * The first token of the policy: the royalty token of CIP-27 (no royalties, 0 %) with the name of the collection
 * registered by CIP-88, so wallets and marketplaces show "Cardano Wrapped 2026". Only the wallet of the pool sets it up.
 */
export async function buildWrappedCollection(changeAddressHex: string, utxosHex: string[]): Promise<Answer<string>> {
  return answer(async () => {
    const year = wrappedYear();
    const owner = ownerStakeHash();
    if (!owner || walletStakeHashOf(Address.from_hex(changeAddressHex)) !== owner) throw new UserError("Only the wallet of the [TOOLS] pool sets up the collection.");
    const script = policyScript(year);
    const policyId = script.hash().to_hex();
    if (await collectionReady(policyId)) throw new UserError("The collection is already set up.");
    if (!Array.isArray(utxosHex) || utxosHex.length === 0) throw new UserError("Your wallet has no ADA to pay the fee.");

    const now = unixToSlot(Math.floor(Date.now() / 1000));
    const royalty = { rate: "0", addr: addressPieces(process.env.MCP_PAY_TO ?? "") };
    const cover = await uploadToIpfs(new File([await (MINT_LOOK === "cyan" ? await coverImageCyan(year) : coverImage(year)).arrayBuffer()], `cardano-wrapped-${year}-cover.png`, { type: "image/png" }));
    if (!cover.ok) throw new UserError(cover.error);
    const registration = policyRegistration({
      policyId,
      scriptCbor: script.to_hex(),
      name: `Cardano Wrapped ${year}`,
      description: COLLECTION_DESCRIPTION,
      image: `ipfs://${cover.value}`,
      royalty,
      nonce: now,
    });
    return buildAndSign({
      changeAddressHex,
      utxosHex,
      ttl: Math.min(now + TTL_SECONDS, lockSlot(year) - 1),
      script,
      name: AssetName.new(new Uint8Array()),
      metadata: [
        { label: 777, json: royalty },
        { label: REGISTRATION_LABEL, json: registration, detailed: true },
      ],
    });
  });
}

/** The NFT as it would be minted, for the preview, and the policy it is minted under. */
export async function prepareWrappedNft(
  input: string,
  walletStakeAddress?: string
): Promise<Answer<{ token: MintToken; policyId: string; minted: boolean; collectionReady: boolean; owner: boolean }>> {
  return answer(async () => {
    const year = wrappedYear();
    const { data, token } = await tokenOf(input);
    const policyId = policyScript(year).hash().to_hex();
    // a number is only given when the mint is built; whoever has one sees it already
    const number = await knownNumber(policyId, stakeKeyHash(data.stakeAddress));
    if (number) {
      token.assetName = assetNameOf(year, number);
      token.name = nftName(year, number, data.persona.title);
    }
    return {
      token,
      policyId,
      // when the API does not answer, minting checks again and says so
      minted: number ? (await supplyOf(policyId, assetNameOf(year, number)).catch(() => 0)) > 0 : false,
      collectionReady: await collectionReady(policyId),
      owner: Boolean(walletStakeAddress) && ownerStakeHash() === stakeKeyHashOrNull(walletStakeAddress!),
    };
  });
}

/**
 * The mint transaction for the wallet given by its change address and UTxOs (hex, as CIP-30 gives them), signed with
 * the policy key. The wallet still has to sign it; afterwards nothing in it can change.
 */
export async function buildWrappedMint(input: string, changeAddressHex: string, utxosHex: string[]): Promise<Answer<string>> {
  return answer(async () => {
    if (!Array.isArray(utxosHex) || utxosHex.length === 0) throw new UserError("Your wallet has no ADA to pay the fee.");
    const year = wrappedYear();
    const { data } = await tokenOf(input);

    if (walletStakeHashOf(Address.from_hex(changeAddressHex)) !== stakeKeyHash(data.stakeAddress)) {
      throw new UserError(`Connect the wallet of ${data.name}: only its owner can mint this Wrapped.`);
    }

    const now = unixToSlot(Math.floor(Date.now() / 1000));
    const ttl = Math.min(now + TTL_SECONDS, lockSlot(year) - 1);
    if (ttl <= now) throw new UserError(`The collection of ${year} is closed.`);

    const script = policyScript(year);
    const policyId = script.hash().to_hex();
    if (!(await collectionReady(policyId))) throw new UserError("The collection is being set up. Please try again in a little while.");
    const stakeHash = stakeKeyHash(data.stakeAddress);
    const known = await knownNumber(policyId, stakeHash);
    const supply = known ? await supplyOf(policyId, assetNameOf(year, known)).catch(() => {
      throw new UserError("The chain data cannot be read right now. Please try again in a minute.");
    }) : 0;
    if (supply > 0) throw new UserError(`The Wrapped ${year} of ${data.name} is already minted.`);
    const last = pending.get(stakeHash);
    // a minute of margin, so the wallet has time to sign before the transaction runs out
    if (last && last.changeAddress === changeAddressHex && last.validUntil - 60 > now) return last.txHex;

    const number = await numberFor(year, stakeHash, policyId);
    const { token } = await tokenOf(input, number);
    const txHex = await buildAndSign({
      changeAddressHex,
      utxosHex,
      ttl,
      script,
      name: AssetName.new(Buffer.from(token.assetName, "utf8")),
      metadata: [{ label: CIP25_LABEL, json: cip25Metadata(policyId, [token]) }],
    });
    pending.set(stakeHash, { txHex, changeAddress: changeAddressHex, validUntil: ttl });
    return txHex;
  });
}

/** The policy ID of a year, public so anyone can check a Wrapped against it; null where the server has no policy key */
export async function wrappedPolicyId(year: number): Promise<string | null> {
  try {
    return policyScript(year).hash().to_hex();
  } catch {
    return null;
  }
}
