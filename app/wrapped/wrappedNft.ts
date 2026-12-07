"use server";

import { answer, Answer, UserError } from "@cardano/answer";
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
import { getTokenDetails } from "@cardano/dbsync";
import fs from "node:fs/promises";
import path from "node:path";
import { uploadToIpfs } from "../mint/uploadToIpfs";
import Image from "./[address]/opengraph-image";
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

function policyScript(year: number) {
  const scripts = NativeScripts.new();
  scripts.add(NativeScript.new_script_pubkey(ScriptPubkey.new(policyKey().to_public().hash())));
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

// in the data directory of the server, next to the statistics: the number each stake key got, per year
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

/** The number a stake key already has for the year, if any */
async function knownNumber(year: number, stakeHash: string) {
  return (await loadNumbers())[year]?.[stakeHash];
}

/**
 * The number of a stake key for the year: the one it got before, or the next free one. A number is free only if
 * no NFT with it is on chain, so even a lost file never hands out a number twice.
 */
function numberFor(year: number, stakeHash: string, policyId: string): Promise<number> {
  const next = numbering.then(async () => {
    const all = await loadNumbers();
    const ofYear = (all[year] ??= {});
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

  const key = `${data.stakeAddress}:${year}:${data.persona.title}:${data.badges.join(",")}`;
  let hash = stored.get(key);
  if (!hash) {
    const picture = await Image({ params: Promise.resolve({ address: encodeURIComponent(input) }) });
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
      name: `Cardano Wrapped ${year}${number ? ` #${String(number).padStart(4, "0")}` : ""}: ${data.persona.title}`,
      description: data.persona.text,
      image: `ipfs://${hash}`,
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

/** The NFT as it would be minted, for the preview, and the policy it is minted under. */
export async function prepareWrappedNft(input: string): Promise<Answer<{ token: MintToken; policyId: string; minted: boolean }>> {
  return answer(async () => {
    const year = wrappedYear();
    const preview = await tokenOf(input);
    const policyId = policyScript(year).hash().to_hex();
    // a number is only given when the mint is built; whoever has one sees it already
    const number = await knownNumber(year, stakeKeyHash(preview.data.stakeAddress));
    const { token } = number ? await tokenOf(input, number) : preview;
    return { token, policyId, minted: number ? await alreadyMinted(policyId, assetNameOf(year, number)) : false };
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

    const changeAddress = Address.from_hex(changeAddressHex);
    const walletStake = BaseAddress.from_address(changeAddress)?.stake_cred();
    const walletStakeHash = walletStake?.to_keyhash()?.to_hex() ?? walletStake?.to_scripthash()?.to_hex();
    if (walletStakeHash !== stakeKeyHash(data.stakeAddress)) {
      throw new UserError(`Connect the wallet of ${data.name}: only its owner can mint this Wrapped.`);
    }

    const now = Math.floor(Date.now() / 1000);
    const ttl = Math.min(unixToSlot(now) + TTL_SECONDS, lockSlot(year) - 1);
    if (ttl <= unixToSlot(now)) throw new UserError(`The collection of ${year} is closed.`);

    const script = policyScript(year);
    const policyId = script.hash().to_hex();
    const known = await knownNumber(year, stakeKeyHash(data.stakeAddress));
    if (known && (await alreadyMinted(policyId, assetNameOf(year, known)))) throw new UserError(`The Wrapped ${year} of ${data.name} is already minted.`);
    const last = pending.get(data.stakeAddress);
    // a minute of margin, so the wallet has time to sign before the transaction runs out
    if (last && last.changeAddress === changeAddressHex && last.validUntil - 60 > unixToSlot(now)) return last.txHex;

    const number = await numberFor(year, stakeKeyHash(data.stakeAddress), policyId);
    const { token } = await tokenOf(input, number);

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

    const utxos = TransactionUnspentOutputs.new();
    for (const hex of utxosHex.slice(0, MAX_UTXOS)) utxos.add(TransactionUnspentOutput.from_hex(hex));

    const name = AssetName.new(Buffer.from(token.assetName, "utf8"));
    const assets = MultiAsset.new();
    assets.set_asset(script.hash(), name, BigNum.one());

    let built: ReturnType<TransactionBuilder["build_tx"]> | undefined;
    let failure: unknown;
    for (const strategy of [CoinSelectionStrategyCIP2.RandomImproveMultiAsset, CoinSelectionStrategyCIP2.LargestFirstMultiAsset]) {
      try {
        const builder = TransactionBuilder.new(config);
        builder.set_ttl_bignum(BigNum.from_str(`${ttl}`));
        const mint = MintBuilder.new();
        mint.add_asset(MintWitness.new_native_script(NativeScriptSource.new(script)), name, Int.new_i32(1));
        builder.set_mint_builder(mint);
        builder.add_json_metadatum_with_schema(BigNum.from_str(`${CIP25_LABEL}`), JSON.stringify(cip25Metadata(policyId, [token])), MetadataJsonSchema.NoConversions);
        builder.add_required_signer(Ed25519KeyHash.from_hex(policyKey().to_public().hash().to_hex()));
        builder.add_output(
          TransactionOutputBuilder.new()
            .with_address(changeAddress)
            .next()
            .with_asset_and_min_required_coin_by_utxo_cost(assets, DataCost.new_coins_per_byte(BigNum.from_str(`${params.coinsPerUtxoByte}`)))
            .build()
        );
        builder.add_inputs_from(utxos, strategy);
        builder.add_change_if_needed(changeAddress);
        built = builder.build_tx();
        break;
      } catch (error) {
        failure ??= error;
      }
    }
    if (!built) {
      console.error("Wrapped mint could not be built", failure);
      throw new UserError("Your wallet holds too little ADA for the mint: it needs about 2 ADA.");
    }

    const signed = FixedTransaction.from_bytes(built.to_bytes());
    signed.sign_and_add_vkey_signature(policyKey());
    const txHex = signed.to_hex();
    pending.set(data.stakeAddress, { txHex, changeAddress: changeAddressHex, validUntil: ttl });
    return txHex;
  });
}
