"use client";

import { assetKey, assetsInUtxos, lovelaceInUtxos, WalletAsset } from "@cardano/assets";
import { adaToLovelace, formatAda, formatLovelace, formatUnits, parseUnits, shortenId, unitsText } from "@cardano/format";
import { minSendLovelace, sendFunds } from "@cardano/send";
import { WALLET_CHANGED, walletUtxos } from "@cardano/transaction";
import { HandleNote } from "@components/HandleAddress";
import TxResult from "@components/TxResult";
import { Clearable, Field, inputClass, Notice, secondaryButtonClass, textareaClass } from "@components/ui";
import { useBrowserFormat } from "@components/useBrowserFormat";
import { useHandle } from "@components/useHandles";
import { useRecipient } from "@components/useRecipient";
import { ConnectedWallet } from "@components/useWallet";
import { CheckIcon, PaperAirplaneIcon, PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { TokenPicture, useTokenLooks } from "./tokenLooks";
import TokenPicker from "./TokenPicker";
import { loadTokenUnits, TokenUnits } from "./tokenUnits";

/** An amount field without the little arrows: nobody steps to the amount to send */
const amountClass = `${inputClass} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`;

interface TokenRow {
  key: string;
  amount: string;
}

/** ADA to the last digit: what is confirmed is what is sent. */
const exactAda = (lovelace: bigint) => formatLovelace(Number(lovelace), { maxDigits: 6 });

/** Sends ADA and tokens of the connected wallet to an address, a stake address or a $handle. */
export default function SendFunds({ wallet }: { wallet: ConnectedWallet }) {
  useBrowserFormat();
  const [target, setTarget] = useState("");
  const [ada, setAda] = useState("");
  const [rows, setRows] = useState<TokenRow[]>([]);
  const [loaded, setLoaded] = useState<{ wallet: ConnectedWallet; lovelace: bigint; assets: WalletAsset[] } | null>(null);
  const [reload, setReload] = useState(0);
  /** In which unit the tokens picked so far are counted, by asset */
  const [units, setUnits] = useState<Record<string, TokenUnits>>({});
  const [picking, setPicking] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<{ txHash: string; what: string; to: string } | null>(null);

  const recipient = useRecipient(target);
  const recipientHandle = useHandle(recipient.handle ? undefined : recipient.address);

  useEffect(() => {
    let cancelled = false;
    walletUtxos(wallet.connection).then((utxos) => {
      if (!cancelled) setLoaded({ wallet, lovelace: lovelaceInUtxos(utxos), assets: assetsInUtxos(utxos) });
    });
    return () => {
      cancelled = true;
    };
  }, [wallet, reload]);

  useEffect(() => {
    const changed = () => setReload((count) => count + 1);
    window.addEventListener(WALLET_CHANGED, changed);
    return () => window.removeEventListener(WALLET_CHANGED, changed);
  }, []);

  const funds = loaded?.wallet === wallet ? loaded : null;
  const assets = useMemo(() => new Map((funds?.assets ?? []).map((asset) => [assetKey(asset.policyId, asset.name), asset])), [funds]);
  const { looks, loading: looksLoading } = useTokenLooks(wallet.stakeAddress, assets);
  const lookList = useMemo(() => [...looks.values()], [looks]);
  const pickedKeys = useMemo(() => new Set(rows.map((row) => row.key)), [rows]);

  const missingUnits = [...new Set(rows.map((row) => row.key).filter((key) => key && !units[key]))].sort().join(",");
  useEffect(() => {
    if (!missingUnits) return;
    let cancelled = false;
    Promise.all(
      missingUnits.split(",").map(async (key) => {
        const [policyId, name] = key.split(".");
        // not known: the amount is then given as it is on chain, and the field says so
        return [key, await loadTokenUnits(policyId, name).catch((): TokenUnits => ({ decimals: 0 }))] as const;
      })
    ).then((entries) => {
      if (!cancelled) setUnits((known) => ({ ...known, ...Object.fromEntries(entries) }));
    });
    return () => {
      cancelled = true;
    };
  }, [missingUnits]);

  const picked = rows.map((row) => {
    const asset = assets.get(row.key);
    const unit = units[row.key];
    // of a single token there is nothing to choose
    const quantity = asset?.quantity === 1n ? 1n : unit ? parseUnits(row.amount, unit.decimals) : null;
    const error = !asset
      ? "No longer in this wallet"
      : !unit || asset.quantity === 1n
        ? undefined
        : row.amount.trim() === ""
          ? "Enter an amount"
          : quantity == null
            ? unit.decimals > 0
              ? `A number above 0 with at most ${unit.decimals} decimals`
              : "Whole number ≥ 1"
            : quantity > asset.quantity
              ? `Only ${formatUnits(asset.quantity, unit.decimals)} in wallet`
              : undefined;
    return { key: row.key, asset, unit, quantity, error };
  });
  const tokensReady = picked.every((row) => row.asset && row.unit && row.quantity != null && !row.error);
  const tokens = new Map(tokensReady ? picked.map((row) => [row.key, row.quantity!]) : []);

  // an output has to carry a minimum of ADA. With tokens it is filled in, a payment of ADA alone is not changed behind the back
  const minimum = tokensReady ? minSendLovelace(recipient.address || wallet.changeAddress, tokens) : undefined;
  const typed = adaToLovelace(ada);
  const raised = minimum != null && rows.length > 0 && typed < minimum;
  const lovelace = raised ? minimum : typed;
  const adaError =
    ada.trim() !== "" && typed === 0n
      ? "Not an amount of ADA"
      : minimum != null && rows.length === 0 && ada.trim() !== "" && typed < minimum
        ? `At least ${exactAda(minimum)}, the network does not take less`
        : funds && lovelace > funds.lovelace
          ? "More than in wallet"
          : undefined;

  const ownAddress = recipient.keyHash != null && wallet.keyHashes.includes(recipient.keyHash);
  const ready = funds != null && recipient.address !== "" && !recipient.error && !recipient.resolving && tokensReady && lovelace > 0n && !adaError && !sending;
  const what = [
    exactAda(lovelace),
    ...picked.flatMap(({ key, unit, quantity }) => (unit && quantity != null ? [`${formatUnits(quantity, unit.decimals)} ${unit.ticker ?? looks.get(key)?.name ?? key}`] : [])),
  ].join(", ");

  const setAmount = (key: string, amount: string) => setRows(rows.map((row) => (row.key === key ? { ...row, amount } : row)));
  const toggle = (key: string) => setRows(pickedKeys.has(key) ? rows.filter((row) => row.key !== key) : [...rows, { key, amount: "" }]);

  const send = async () => {
    const typedAs = recipient.handle ?? recipient.stakeAddress;
    const warning = recipient.script ? "\n\nTHIS ADDRESS BELONGS TO A SCRIPT. What a smart contract does not expect can be lost for good." : "";
    if (!confirm(`Send ${what} to\n\n${typedAs ? `${typedAs}, received at\n` : ""}${recipient.address}${warning}\n\nThe transaction fee comes on top. This cannot be undone.`)) return;
    setSending(true);
    try {
      const txHash = await sendFunds(wallet.connection, recipient.address, lovelace, tokens);
      setSent({ txHash, what, to: recipient.handle ?? shortenId(recipient.address, 14) });
      setTarget("");
      setAda("");
      setRows([]);
      setPicking(false);
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <TxResult
        title="Sent"
        txHashes={[sent.txHash]}
        onReset={() => {
          setSent(null);
          setReload(reload + 1);
        }}
        resetLabel="Send something else"
      >
        <p className="text-sm text-base-content/65">
          {sent.what} to <span className="break-all">{sent.to}</span>
        </p>
      </TxResult>
    );
  }

  return (
    <div className="surface flex flex-col gap-4 p-5">
      <div>
        <h2 className="text-base font-semibold tracking-tight">Send from your wallet</h2>
        <p className="text-xs text-base-content/55">
          {wallet.info.name}
          {funds ? `, ${formatAda(Number(funds.lovelace))} and ${funds.assets.length} kind${funds.assets.length === 1 ? "" : "s"} of tokens to spend` : null}
        </p>
      </div>

      <Field label="To: address, stake address or $handle" error={target.trim() === "" || recipient.resolving ? undefined : recipient.error}>
        <Clearable value={target} onClear={() => setTarget("")}>
          <textarea className={`${textareaClass} font-mono text-xs`} rows={2} value={target} onChange={(e) => setTarget(e.target.value)} placeholder="addr1…, stake1… or $handle" spellCheck={false} autoComplete="off" />
        </Clearable>
        <HandleNote input={recipient} />
        {recipient.stakeAddress && !recipient.error ? (
          recipient.resolving ? (
            <span className="text-[11px] text-base-content/45">Looking up an address of this wallet…</span>
          ) : (
            <span className="text-[11px] text-base-content/55">
              Received at an address of this wallet: <span className="break-all font-mono text-base-content/80">{recipient.address}</span>
            </span>
          )
        ) : null}
        {recipientHandle ? <span className="text-[11px] text-base-content/55">Belongs to the wallet of {recipientHandle}</span> : null}
      </Field>
      {recipient.script ? <Notice tone="warning">This address belongs to a script, not to a wallet key. A smart contract can lose what it does not expect. Send only if you know what it does.</Notice> : null}
      {ownAddress ? <Notice>This is an address of the connected wallet itself.</Notice> : null}

      <div className="grid gap-4 sm:max-w-sm">
        <Field
          label="₳ to send"
          error={adaError}
          hint={raised && !adaError ? `Raised to ${exactAda(minimum)}: tokens can only be sent together with a minimum of ADA` : "The transaction fee of about 0.2 ₳ comes on top"}
        >
          <input className={amountClass} type="number" min="0" step="any" inputMode="decimal" value={ada} onChange={(e) => setAda(e.target.value)} placeholder={rows.length > 0 ? "minimum" : "10"} />
        </Field>
      </div>

      {/* above what is picked, so that the pictures stay where they are while the list below grows */}
      <button type="button" className={`${secondaryButtonClass} w-fit`} aria-expanded={picking} onClick={() => setPicking(!picking)} disabled={assets.size === 0}>
        {picking ? <CheckIcon className="size-4" /> : <PlusIcon className="size-4" />}
        {picking ? "Done picking" : "Add tokens or NFTs"}
      </button>
      {picking && assets.size > 0 ? <TokenPicker looks={lookList} loading={looksLoading} picked={pickedKeys} onToggle={toggle} /> : null}
      {rows.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {rows.map((row, index) => {
            const { asset, unit, error } = picked[index];
            const look = looks.get(row.key);
            const single = asset?.quantity === 1n;
            const collection = look?.collection?.name ?? (look?.registry ? undefined : shortenId(row.key.split(".")[0], 8));
            return (
              <li key={row.key} className="flex flex-wrap items-center gap-3 rounded-field border border-line bg-base-300/70 p-2 sm:flex-nowrap">
                <div className="size-16 shrink-0 overflow-hidden rounded-field bg-base-300">{look ? <TokenPicture look={look} /> : null}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={look?.name}>
                    {look?.name ?? "No longer in this wallet"}
                  </p>
                  {collection ? <p className={`truncate text-xs text-base-content/55 ${look?.collection?.name ? "" : "font-mono"}`}>{collection}</p> : null}
                  {asset && unit && !single ? (
                    <p className="text-[11px] text-base-content/45 tabular-nums">
                      {formatUnits(asset.quantity, unit.decimals)} {unit.ticker ?? ""} in wallet{unit.decimals === 0 ? ", no decimals known" : ""}
                    </p>
                  ) : null}
                </div>
                {/* a single token needs no amount typed */}
                {single ? null : (
                  <div className="order-last flex w-full flex-col gap-1 sm:order-none sm:w-60">
                    <div className="flex gap-2">
                      <input
                        className={amountClass}
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        placeholder="Amount"
                        aria-label={`Amount of ${look?.name ?? "the token"}`}
                        value={row.amount}
                        disabled={!asset || !unit}
                        onChange={(e) => setAmount(row.key, e.target.value)}
                      />
                      <button type="button" className="btn border-line bg-base-300" disabled={!asset || !unit} onClick={() => asset && unit && setAmount(row.key, unitsText(asset.quantity, unit.decimals))}>
                        All
                      </button>
                    </div>
                    {error ? <span className="text-[11px] text-error">{error}</span> : null}
                    {asset && !unit ? <span className="text-[11px] text-base-content/45">Looking up its decimals…</span> : null}
                  </div>
                )}
                <button type="button" className="btn btn-ghost btn-square text-base-content/45 hover:text-error" onClick={() => toggle(row.key)} aria-label={`Remove ${look?.name ?? "token"}`}>
                  <XMarkIcon className="size-4" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className="btn btn-primary" disabled={!ready} onClick={send}>
          {sending ? <span className="loading loading-spinner loading-sm" /> : <PaperAirplaneIcon className="size-4" />}
          Send
        </button>
        {ready ? <span className="text-sm text-base-content/65">{what}</span> : null}
      </div>
      <p className="text-xs text-base-content/45">
        Rewards have to be withdrawn before they can be sent. To send everything at once, use{" "}
        <Link href="/close" className="underline hover:text-primary">
          Close wallet
        </Link>
        .
      </p>
    </div>
  );
}
