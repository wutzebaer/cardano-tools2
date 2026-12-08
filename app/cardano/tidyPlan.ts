/**
 * Tidying a wallet: its tokens into few outputs that hold no more ADA than they must, a few small outputs of plain
 * ADA that can serve as collateral, and the rest of the ADA in one piece. Everything stays at the wallet's own address.
 * The serialization library is handed in, so that the tests can build the same transactions with its Node build.
 */
import type * as SerializationLib from "@emurgo/cardano-serialization-lib-browser";

type Lib = typeof SerializationLib;
type Utxo = SerializationLib.TransactionUnspentOutput;

export interface PlanAsset {
  policyId: string;
  /** Asset name as hex */
  name: string;
  quantity: bigint;
}

/** Kinds of tokens one output holds at most: more would make every transaction that touches one of them large. */
export const BUNDLE_SIZE = 30;
/** What smart contracts ask for as collateral, and what wallets look for: an output of plain ADA of this size. */
export const COLLATERAL_LOVELACE = 5_000_000n;
export const COLLATERAL_COUNT = 3;
/** An output of plain ADA up to this size counts as ready for collateral. */
const COLLATERAL_MAX = 10_000_000n;
/** With outputs for collateral set aside, at least this much has to be left in the main output. */
const MAIN_OUTPUT_MIN = 5_000_000n;

/**
 * The tokens in as few outputs as the bundle size allows, the tokens of a policy together: a policy with more kinds
 * than fit is cut into full bundles, what is left of it and the smaller policies share the remaining ones.
 */
export function bundleAssets(assets: PlanAsset[], size = BUNDLE_SIZE): PlanAsset[][] {
  const byPolicy = new Map<string, PlanAsset[]>();
  for (const asset of assets) byPolicy.set(asset.policyId, [...(byPolicy.get(asset.policyId) ?? []), asset]);
  const bundles: PlanAsset[][] = [];
  const groups: PlanAsset[][] = [];
  for (const policyId of [...byPolicy.keys()].sort()) {
    const sorted = byPolicy.get(policyId)!.sort((a, b) => a.name.localeCompare(b.name));
    while (sorted.length > size) bundles.push(sorted.splice(0, size));
    if (sorted.length > 0) groups.push(sorted);
  }
  // the largest first, each into the first bundle that has room for all of it
  const open: PlanAsset[][] = [];
  for (const group of groups.sort((a, b) => b.length - a.length)) {
    const fitting = open.find((bundle) => bundle.length + group.length <= size);
    if (fitting) fitting.push(...group);
    else open.push([...group]);
  }
  return [...bundles, ...open];
}

/** How a wallet's outputs are laid out. */
export interface WalletShape {
  utxos: number;
  /** Outputs that hold tokens */
  tokenUtxos: number;
  /** Lovelace in outputs that hold tokens: it moves only together with them */
  boundLovelace: bigint;
  /** Outputs of plain ADA of a size wallets take as collateral */
  collateral: number;
}

export function shapeOf(outputs: { lovelace: bigint; tokens: number }[]): WalletShape {
  const withTokens = outputs.filter((output) => output.tokens > 0);
  return {
    utxos: outputs.length,
    tokenUtxos: withTokens.length,
    boundLovelace: withTokens.reduce((sum, output) => sum + output.lovelace, 0n),
    collateral: outputs.filter((output) => output.tokens === 0 && output.lovelace >= COLLATERAL_LOVELACE && output.lovelace <= COLLATERAL_MAX).length,
  };
}

/** Tidying pays off when it leaves fewer outputs, frees ADA from the tokens or adds an output for collateral. */
export function worthTidying(before: WalletShape, after: WalletShape) {
  return after.utxos < before.utxos || after.boundLovelace + 500_000n < before.boundLovelace || after.collateral > before.collateral;
}

export interface TidyParams {
  minFeeA: number;
  minFeeB: number;
  coinsPerUtxoByte: number;
  poolDeposit: number;
  keyDeposit: number;
  maxValueSize: number;
  maxTxSize: number;
}

export interface TidyPlan {
  /** Independent of each other: each spends its own part of the wallet */
  transactions: SerializationLib.Transaction[];
  /** Lovelace of all fees */
  fee: bigint;
  before: WalletShape;
  after: WalletShape;
  /** Outputs with a datum or a script that are left as they are */
  untouched: number;
}

const coinOf = (utxo: Utxo) => BigInt(utxo.output().amount().coin().to_str());

function assetsOf(value: SerializationLib.Value): PlanAsset[] {
  const assets: PlanAsset[] = [];
  const multiAsset = value.multiasset();
  if (!multiAsset) return assets;
  const policies = multiAsset.keys();
  for (let p = 0; p < policies.len(); p++) {
    const policy = policies.get(p);
    const policyAssets = multiAsset.get(policy)!;
    const names = policyAssets.keys();
    for (let n = 0; n < names.len(); n++) {
      const name = names.get(n);
      assets.push({ policyId: policy.to_hex(), name: Buffer.from(name.name()).toString("hex"), quantity: BigInt(policyAssets.get(name)!.to_str()) });
    }
  }
  return assets;
}

/** The tokens of several outputs, the same token added up. */
function sumAssets(utxos: Utxo[]): PlanAsset[] {
  const sums = new Map<string, PlanAsset>();
  for (const utxo of utxos) {
    for (const asset of assetsOf(utxo.output().amount())) {
      const key = `${asset.policyId}.${asset.name}`;
      const known = sums.get(key);
      if (known) known.quantity += asset.quantity;
      else sums.set(key, asset);
    }
  }
  return [...sums.values()];
}

/**
 * One transaction that spends these outputs and lays them out anew. Throws if they do not fit into a transaction or
 * hold too little ADA for it.
 */
function tidyTransaction(lib: Lib, utxos: Utxo[], changeAddress: SerializationLib.Address, params: TidyParams, ttl: number, collateral: number) {
  const big = (value: number | bigint) => lib.BigNum.from_str(`${value}`);
  const txBuilder = lib.TransactionBuilder.new(
    lib.TransactionBuilderConfigBuilder.new()
      .fee_algo(lib.LinearFee.new(big(params.minFeeA), big(params.minFeeB)))
      .coins_per_utxo_byte(big(params.coinsPerUtxoByte))
      .pool_deposit(big(params.poolDeposit))
      .key_deposit(big(params.keyDeposit))
      .max_value_size(params.maxValueSize)
      .max_tx_size(params.maxTxSize)
      .build()
  );
  txBuilder.set_ttl(ttl);
  for (const utxo of utxos) {
    txBuilder.add_regular_input(utxo.output().address(), utxo.input(), utxo.output().amount());
  }
  const dataCost = lib.DataCost.new_coins_per_byte(big(params.coinsPerUtxoByte));
  for (const bundle of bundleAssets(sumAssets(utxos))) {
    const multiAsset = lib.MultiAsset.new();
    for (const asset of bundle) {
      multiAsset.set_asset(lib.ScriptHash.from_hex(asset.policyId), lib.AssetName.new(Buffer.from(asset.name, "hex")), big(asset.quantity));
    }
    // with the least ADA an output of these tokens has to hold
    txBuilder.add_output(lib.TransactionOutputBuilder.new().with_address(changeAddress).next().with_asset_and_min_required_coin_by_utxo_cost(multiAsset, dataCost).build());
  }
  for (let i = 0; i < collateral; i++) {
    txBuilder.add_output(lib.TransactionOutput.new(changeAddress, lib.Value.new(big(COLLATERAL_LOVELACE))));
  }
  // the rest of the ADA, in one output
  if (!txBuilder.add_change_if_needed(changeAddress)) {
    throw new Error("There is too little ADA to pay the fee and the minimum an output has to hold");
  }
  const tx = txBuilder.build_tx();
  if (collateral > 0) {
    const outputs = tx.body().outputs();
    const main = BigInt(outputs.get(outputs.len() - 1).amount().coin().to_str());
    if (main < MAIN_OUTPUT_MIN) throw new Error("Too little ADA is left beside the outputs for collateral");
  }
  return tx;
}

/**
 * The transactions that tidy a wallet, and how it looks before and after. A wallet whose outputs do not fit into one
 * transaction is tidied in several: each lays out its own part, and only the last one, which holds the plain ADA,
 * sets the outputs for collateral aside.
 */
export function planTidy(lib: Lib, walletUtxos: Utxo[], changeAddress: SerializationLib.Address, params: TidyParams, ttl: number): TidyPlan {
  // an output with a datum or a script was put there on purpose and stays
  const plain = (utxo: Utxo) => !utxo.output().has_data_hash() && !utxo.output().has_plutus_data() && !utxo.output().has_script_ref();
  const untouched = walletUtxos.filter((utxo) => !plain(utxo));
  const firstPolicy = (utxo: Utxo) => assetsOf(utxo.output().amount())[0]?.policyId;
  // the tokens of a policy next to each other, so that they meet in one transaction; the plain ADA last
  let remaining = walletUtxos.filter(plain).sort((a, b) => {
    const [policyA, policyB] = [firstPolicy(a), firstPolicy(b)];
    if (policyA && policyB) return policyA.localeCompare(policyB);
    if (policyA || policyB) return policyA ? -1 : 1;
    return coinOf(b) > coinOf(a) ? 1 : coinOf(b) < coinOf(a) ? -1 : 0;
  });
  if (remaining.length === 0) throw new Error("Your wallet reports no ADA or tokens. If you just received some, wait until the wallet shows them.");

  const transactions: SerializationLib.Transaction[] = [];
  while (remaining.length > 0) {
    // as many outputs as fit: all of them if possible, otherwise half as many until the transaction can be built
    let count = remaining.length;
    let tx: SerializationLib.Transaction | undefined;
    let failure: unknown;
    while (count >= 1 && !tx) {
      const last = count === remaining.length;
      // fewer outputs for collateral if the ADA does not reach for all of them
      for (let collateral = last ? COLLATERAL_COUNT : 0; collateral >= 0 && !tx; collateral--) {
        try {
          tx = tidyTransaction(lib, remaining.slice(0, count), changeAddress, params, ttl, collateral);
        } catch (error) {
          failure = error;
        }
      }
      if (!tx) count = count === 1 ? 0 : Math.ceil(count / 2);
    }
    if (!tx) throw failure;
    transactions.push(tx);
    remaining = remaining.slice(count);
  }

  const shapeInput = (value: SerializationLib.Value) => ({ lovelace: BigInt(value.coin().to_str()), tokens: assetsOf(value).length });
  const kept = untouched.map((utxo) => shapeInput(utxo.output().amount()));
  const created = transactions.flatMap((tx) => {
    const outputs = tx.body().outputs();
    return Array.from({ length: outputs.len() }, (_, i) => shapeInput(outputs.get(i).amount()));
  });
  return {
    transactions,
    fee: transactions.reduce((sum, tx) => sum + BigInt(tx.body().fee().to_str()), 0n),
    before: shapeOf(walletUtxos.map((utxo) => shapeInput(utxo.output().amount()))),
    after: shapeOf([...kept, ...created]),
    untouched: untouched.length,
  };
}
