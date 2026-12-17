"use client";

import { formatAda, shortenId } from "@cardano/format";
import { currentSlot } from "@cardano/network";
import { protocol } from "@cardano/protocol";
import { refreshProtocol } from "@cardano/protocolLoad";
import { COLLATERAL_COUNT, COLLATERAL_LOVELACE, planTidy, TidyPlan, worthTidying } from "@cardano/tidyPlan";
import { signAndSubmitTransaction, TTL_SECONDS, walletUtxos } from "@cardano/transaction";
import ConnectWallet from "@components/ConnectWallet";
import TxResult from "@components/TxResult";
import { Notice } from "@components/ui";
import { useBrowserFormat } from "@components/useBrowserFormat";
import { useHandle } from "@components/useHandles";
import { ConnectedWallet } from "@components/useWallet";
import * as lib from "@emurgo/cardano-serialization-lib-browser";
import { useEffect, useState } from "react";

/** The transactions that tidy the wallet as it is right now, valid for the next minutes. */
async function planFor(wallet: ConnectedWallet) {
  await refreshProtocol();
  const utxos = await walletUtxos(wallet.connection);
  return planTidy(lib, utxos, lib.Address.from_bech32(wallet.changeAddress), protocol(), currentSlot() + TTL_SECONDS);
}

function Tidy({ wallet }: { wallet: ConnectedWallet }) {
  useBrowserFormat();
  const [loaded, setLoaded] = useState<{ wallet: ConnectedWallet; plan?: TidyPlan; error?: string } | null>(null);
  const [reload, setReload] = useState(0);
  const handle = useHandle(wallet.stakeAddress);
  const [progress, setProgress] = useState<{ transaction: number; of: number } | null>(null);
  const [sending, setSending] = useState(false);
  const [txHashes, setTxHashes] = useState<string[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    planFor(wallet)
      .then((plan) => ({ wallet, plan }))
      .catch((error) => ({ wallet, error: error instanceof Error ? error.message : String(error) }))
      .then((result) => {
        if (!cancelled) setLoaded(result);
      });
    return () => {
      cancelled = true;
    };
  }, [wallet, reload]);

  const current = loaded?.wallet === wallet ? loaded : null;
  const plan = current?.plan;
  const worth = plan ? worthTidying(plan.before, plan.after) : false;
  const freed = plan ? Number(plan.before.boundLovelace - plan.after.boundLovelace) : 0;

  const tidy = async () => {
    setSending(true);
    try {
      // planned anew: the wallet may have changed since the page was opened, and a transaction is valid for minutes only
      const fresh = await planFor(wallet);
      const sent: string[] = [];
      for (const tx of fresh.transactions) {
        setProgress({ transaction: sent.length + 1, of: fresh.transactions.length });
        sent.push(await signAndSubmitTransaction(wallet.connection, tx));
      }
      setTxHashes(sent);
    } finally {
      setSending(false);
      setProgress(null);
    }
  };

  if (txHashes) {
    return (
      <TxResult
        title="Wallet tidied"
        txHashes={txHashes}
        onReset={() => {
          setTxHashes(null);
          setLoaded(null);
          setReload(reload + 1);
        }}
        resetLabel="Check the wallet again"
      >
        <p className="text-sm text-base-content/65">Once confirmed, your wallet shows the new outputs. Until then it may still list the old ones.</p>
      </TxResult>
    );
  }

  const rows = plan
    ? [
        { label: "Outputs (UTxOs)", hint: "Fewer outputs make transactions smaller and cheaper", before: `${plan.before.utxos}`, after: `${plan.after.utxos}` },
        {
          label: "ADA tied to tokens",
          hint: `In ${plan.before.tokenUtxos} output${plan.before.tokenUtxos === 1 ? "" : "s"} now, ${plan.after.tokenUtxos} afterwards: this ADA moves only together with the tokens`,
          before: formatAda(Number(plan.before.boundLovelace)),
          after: formatAda(Number(plan.after.boundLovelace)),
        },
        {
          label: "Outputs ready as collateral",
          hint: `Plain ADA of about ${formatAda(Number(COLLATERAL_LOVELACE))}, which smart contracts ask for as a pledge`,
          before: `${plan.before.collateral}`,
          after: `${plan.after.collateral}`,
        },
      ]
    : [];

  return (
    <div className="flex flex-col gap-6">
      <Notice>
        Over time a wallet collects many small outputs (UTxOs), and every output with tokens keeps some ADA tied to it. Tidying puts the tokens into few outputs that hold no more
        ADA than they must, sets up to {COLLATERAL_COUNT} outputs of {formatAda(Number(COLLATERAL_LOVELACE))} aside that smart contracts can use as collateral, and keeps the rest
        of the ADA in one piece. Nothing leaves the wallet.
      </Notice>

      <div className="surface flex flex-col gap-5 p-5">
        {!current ? (
          <span className="loading loading-spinner loading-md text-primary" />
        ) : current.error ? (
          <Notice tone="error">{current.error}</Notice>
        ) : plan ? (
          <>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>In this wallet ({wallet.info.name})</th>
                    <th className="text-right">Now</th>
                    <th className="text-right">Tidied</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.label}>
                      <td>
                        {row.label}
                        <span className="block text-xs text-base-content/55">{row.hint}</span>
                      </td>
                      <td className="text-right whitespace-nowrap tabular-nums text-base-content/65">{row.before}</td>
                      <td className="text-right whitespace-nowrap font-semibold tabular-nums">{row.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {worth ? (
              <p className="text-sm text-base-content/65">
                {freed > 0 ? (
                  <>
                    Frees about <span className="text-brand inline-block text-base font-semibold">{formatAda(freed)}</span> from the tokens.{" "}
                  </>
                ) : null}
                Costs {formatAda(Number(plan.fee))} of transaction fees
                {plan.transactions.length > 1 ? `, in ${plan.transactions.length} transactions that each ask for a signature, because the wallet is too large for one` : ""}.
              </p>
            ) : (
              <Notice>This wallet is tidy: there are no outputs to merge, no ADA to free and enough outputs for collateral.</Notice>
            )}

            <ul className="flex list-disc flex-col gap-1 pl-5 text-xs text-base-content/55">
              <li>
                Everything goes to the wallet&apos;s own address <span className="font-mono" title={wallet.changeAddress}>{shortenId(wallet.changeAddress, 12)}</span>{handle ? ` (${handle})` : ""}, tokens of a policy next to each other, at most 30
                kinds in one output.
              </li>
              <li>A wallet that received on several addresses shows in this transaction that they belong together.</li>
              <li>
                What is locked in a timelock or a contract is not touched
                {plan.untouched > 0 ? `, and neither ${plan.untouched === 1 ? "is the 1 output" : `are the ${plan.untouched} outputs`} of this wallet that carry a datum or a script` : ""}.
              </li>
            </ul>
          </>
        ) : null}

        {progress ? (
          <Notice>
            Waiting for your signature{progress.of > 1 ? `, transaction ${progress.transaction} of ${progress.of}` : ""}
          </Notice>
        ) : null}

        <div>
          <button className="btn btn-primary" disabled={!plan || !worth || sending} onClick={tidy}>
            {sending ? <span className="loading loading-spinner loading-sm" /> : null}
            Tidy wallet
          </button>
        </div>
      </div>
    </div>
  );
}

export default function TidyWallet() {
  return <ConnectWallet message="Connect the wallet you want to tidy.">{(wallet) => <Tidy wallet={wallet} />}</ConnectWallet>;
}
