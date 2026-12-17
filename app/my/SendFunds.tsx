"use client";

import { assetsInUtxos, lovelaceInUtxos, WalletAsset } from "@cardano/assets";
import { adaToLovelace, formatAda, formatLovelace, shortenId } from "@cardano/format";
import { minSendLovelace, sendFunds } from "@cardano/send";
import { WALLET_CHANGED, walletUtxos } from "@cardano/transaction";
import { HandleNote } from "@components/HandleAddress";
import PickTokens from "@components/PickTokens";
import TxResult from "@components/TxResult";
import { amountClass, Clearable, Field, Notice, textareaClass } from "@components/ui";
import { useBrowserFormat } from "@components/useBrowserFormat";
import { useHandle } from "@components/useHandles";
import { useRecipient } from "@components/useRecipient";
import { useTokenPicks } from "@components/useTokenPicks";
import { ConnectedWallet } from "@components/useWallet";
import { PaperAirplaneIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
/** ADA to the last digit: what is confirmed is what is sent. */
const exactAda = (lovelace: bigint) => formatLovelace(Number(lovelace), { maxDigits: 6 });

/** Sends ADA and tokens of the connected wallet to an address, a stake address or a $handle. */
export default function SendFunds({ wallet }: { wallet: ConnectedWallet }) {
  useBrowserFormat();
  const [target, setTarget] = useState("");
  const [ada, setAda] = useState("");
  const [loaded, setLoaded] = useState<{ wallet: ConnectedWallet; lovelace: bigint; assets: WalletAsset[] } | null>(null);
  const [reload, setReload] = useState(0);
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
  const assets = useMemo(() => funds?.assets ?? [], [funds]);
  const picks = useTokenPicks(wallet.stakeAddress, assets);
  const withTokens = picks.picks.length > 0;
  const tokens = new Map(picks.ready ? picks.tokens.map((token) => [token.key, token.quantity]) : []);

  // an output has to carry a minimum of ADA. With tokens it is filled in, a payment of ADA alone is not changed behind the back
  const minimum = picks.ready ? minSendLovelace(recipient.address || wallet.changeAddress, tokens) : undefined;
  const typed = adaToLovelace(ada);
  const raised = minimum != null && withTokens && typed < minimum;
  const lovelace = raised ? minimum : typed;
  const adaError =
    ada.trim() !== "" && typed === 0n
      ? "Not an amount of ADA"
      : minimum != null && !withTokens && ada.trim() !== "" && typed < minimum
        ? `At least ${exactAda(minimum)}, the network does not take less`
        : funds && lovelace > funds.lovelace
          ? "More than in wallet"
          : undefined;

  const ownAddress = recipient.keyHash != null && wallet.keyHashes.includes(recipient.keyHash);
  const ready = funds != null && recipient.address !== "" && !recipient.error && !recipient.resolving && picks.ready && lovelace > 0n && !adaError && !sending;
  const what = [exactAda(lovelace), ...picks.tokens.map(picks.label)].join(", ");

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
      picks.clear();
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
          <input className={amountClass} type="number" min="0" step="any" inputMode="decimal" value={ada} onChange={(e) => setAda(e.target.value)} placeholder={withTokens ? "minimum" : "10"} />
        </Field>
      </div>

      <PickTokens picks={picks} />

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
