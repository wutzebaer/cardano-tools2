"use client";

import { useBrowserFormat } from "@components/useBrowserFormat";
import { assetsInUtxos, lovelaceInUtxos } from "@cardano/assets";
import { getStakeCheck } from "@cardano/dbsync";
import { moveEverything, MoveProgress } from "@cardano/moveWallet";
import { epochStartUnix } from "@cardano/network";
import { protocol } from "@cardano/protocol";
import { walletUtxos } from "@cardano/transaction";
import { formatAda, formatLocalTime, shortenId } from "@cardano/format";
import { assetNameFromHex } from "@cardano/hex";
import ConnectWallet from "@components/ConnectWallet";
import { HandleNote, useAddressInput } from "@components/HandleAddress";
import TxResult from "@components/TxResult";
import { Clearable, Field, inputClass, Notice } from "@components/ui";
import { ConnectedWallet } from "@components/useWallet";
import { Address, BaseAddress, TransactionUnspentOutput } from "@emurgo/cardano-serialization-lib-browser";
import { useEffect, useState } from "react";
import { lastRewardsEpoch } from "./lateRewards";

type Staking = NonNullable<Awaited<ReturnType<typeof getStakeCheck>>>;

const VISIBLE_TOKENS = 12;

function parseAddress(bech32: string) {
  try {
    return Address.from_bech32(bech32.trim());
  } catch {
    return null;
  }
}

/** The stake key behind a payment address, to notice a target that belongs to the wallet being emptied. */
const stakeKeyOf = (address: Address) => BaseAddress.from_address(address)?.stake_cred().to_keyhash()?.to_hex();

function Move({ wallet }: { wallet: ConnectedWallet }) {
  useBrowserFormat();
  const [target, setTarget] = useState("");
  const [loaded, setLoaded] = useState<{ wallet: ConnectedWallet; utxos: TransactionUnspentOutput[]; staking: Staking | null } | null>(null);
  const [reload, setReload] = useState(0);
  const [unstake, setUnstake] = useState(true);
  const [progress, setProgress] = useState<MoveProgress | null>(null);
  const [sending, setSending] = useState(false);
  const [txHashes, setTxHashes] = useState<string[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    // the staking state is a help, the wallet can be moved without it
    Promise.all([walletUtxos(wallet.connection), getStakeCheck(wallet.stakeAddress).catch(() => null)]).then(([utxos, staking]) => {
      if (!cancelled) setLoaded({ wallet, utxos, staking });
    });
    return () => {
      cancelled = true;
    };
  }, [wallet, reload]);

  const current = loaded?.wallet === wallet ? loaded : null;
  const utxos = current?.utxos ?? [];
  const staking = current?.staking ?? null;
  const lovelace = lovelaceInUtxos(utxos);
  const assets = assetsInUtxos(utxos);

  // a $handle stands for the address it is held at
  const targetInput = useAddressInput(target);
  const targetAddress = parseAddress(targetInput.address);
  const ownStakeKey = parseAddress(wallet.changeAddress) ? stakeKeyOf(Address.from_bech32(wallet.changeAddress)) : undefined;
  const sameWallet = targetAddress != null && ownStakeKey != null && stakeKeyOf(targetAddress) === ownStakeKey;
  const targetError =
    target.trim() === "" || targetInput.resolving ? undefined : (targetInput.error ?? (!targetAddress ? "Not a valid address" : sameWallet ? "This address belongs to the wallet you are emptying" : undefined));

  const registered = staking?.registered === true;
  const rewards = staking?.rewardsAvailable ?? 0;
  // the chain pays rewards out only after the choice about the voting rights, and deregisters no key with rewards left:
  // such a wallet gets the choice "do not take part" made first, in a transaction of its own
  const needsVoteFirst = registered && rewards > 0 && !staking?.drepId;
  const willUnstake = registered && unstake;
  // when the last rewards for what is in the wallet now have been credited, nothing if none are to be expected
  const lastEpoch = staking && lastRewardsEpoch(staking);
  const lastRewardsAt = lastEpoch != null ? formatLocalTime(new Date(epochStartUnix(lastEpoch) * 1000)) : null;
  const arriving = Number(lovelace) + (willUnstake ? protocol().keyDeposit + rewards : 0);

  const send = async () => {
    if (!targetAddress) return;
    const what = [`${formatAda(Number(lovelace))}`, assets.length > 0 ? `${assets.length} kind${assets.length === 1 ? "" : "s"} of tokens` : null, willUnstake ? "the staking deposit and rewards" : null]
      .filter(Boolean)
      .join(", ");
    if (!confirm(`Send everything in this wallet (${what}) to\n\n${targetInput.handle ? `${targetInput.handle}, held at\n` : ""}${targetInput.address}\n\nCompare the address with the one your new wallet shows. This cannot be undone.${willUnstake && lastRewardsAt ? `\n\nYou also stop staking now: rewards that would still arrive, the last ones by ${lastRewardsAt}, go to the treasury of Cardano. If you emptied this wallet before and waited for its last rewards, that is only the little that the few ₳ you sent back and the waiting rewards would still earn.` : ""}`)) return;
    setSending(true);
    try {
      setTxHashes(await moveEverything(wallet.connection, targetAddress, willUnstake ? BigInt(rewards) : null, willUnstake && needsVoteFirst, setProgress));
    } finally {
      setSending(false);
      setProgress(null);
    }
  };

  if (txHashes) {
    return (
      <TxResult
        title="Wallet emptied"
        txHashes={txHashes}
        support={false}
        onReset={() => {
          setTxHashes(null);
          setLoaded(null);
          setReload(reload + 1);
        }}
        resetLabel="Check the wallet again"
      >
        <p className="text-sm text-base-content/65">Once confirmed, everything is at the new address. The new wallet has to be delegated to a pool again to earn rewards.</p>
        {registered && !willUnstake ? (
          <p className="text-sm text-base-content/65">
            The old wallet is still registered for staking, so keep its recovery phrase: its {formatAda(protocol().keyDeposit)} deposit and any rewards are still there. To get them, send
            about 3 ₳ back to it for the fee and empty it here once more with &quot;Stop staking&quot; ticked.
            {lastRewardsAt ? ` Wait until ${lastRewardsAt} with that, the last rewards arrive by then.` : ""} If you have a governance action open, wait until its deposit is back. If a stake pool pays its rewards to it, wait until the
            pool has retired and its deposit and last rewards have arrived.
          </p>
        ) : null}
      </TxResult>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Notice>
        For giving up a wallet or moving to a new one: everything the connected wallet holds, all ADA and all tokens, goes to the address you enter, in as few transactions as
        possible. Nothing is left behind for fees, so make sure the address belongs to a wallet you control.
      </Notice>

      <div className="surface flex flex-col gap-5 p-5">
        <Field label="Send everything to" error={targetError} hint="A receive address of the new wallet, addr1…, or its $handle">
          <Clearable value={target} onClear={() => setTarget("")}>
            <input className={`${inputClass} font-mono text-xs`} value={target} onChange={(e) => setTarget(e.target.value)} placeholder="addr1… or $handle" spellCheck={false} autoComplete="off" />
          </Clearable>
          <HandleNote input={targetInput} />
        </Field>

        {!current ? (
          <span className="loading loading-spinner loading-md text-primary" />
        ) : (
          <>
            <div>
              <p className="section-label">In this wallet ({wallet.info.name})</p>
              <p className="mt-1">
                <span className="text-brand text-2xl font-semibold tracking-tight">{formatAda(Number(lovelace))}</span>
                <span className="ml-2 text-sm text-base-content/55">
                  in {utxos.length} UTxO{utxos.length === 1 ? "" : "s"}
                  {assets.length > 0 ? `, ${assets.length} kind${assets.length === 1 ? "" : "s"} of tokens` : ", no tokens"}
                </span>
              </p>
              {assets.length > 0 ? (
                <ul className="mt-2 flex flex-col gap-0.5 font-mono text-xs text-base-content/65">
                  {assets.slice(0, VISIBLE_TOKENS).map((asset) => (
                    <li key={`${asset.policyId}.${asset.name}`}>
                      {`${asset.quantity}`} {asset.name ? assetNameFromHex(asset.name) || "(no name)" : "Royalty token"} · {shortenId(asset.policyId)}
                    </li>
                  ))}
                  {assets.length > VISIBLE_TOKENS ? <li>and {assets.length - VISIBLE_TOKENS} more</li> : null}
                </ul>
              ) : null}
            </div>

            {registered ? (
              <div className="flex flex-col gap-2">
                <label className="flex items-start gap-3 text-sm">
                  <input type="checkbox" className="checkbox checkbox-sm mt-0.5" checked={willUnstake} onChange={(e) => setUnstake(e.target.checked)} />
                  <span>
                    Stop staking with this wallet as well
                    <span className="block text-base-content/65">
                      Deregisters the stake key, which returns its {formatAda(protocol().keyDeposit)} deposit{rewards > 0 ? ` and pays out ${formatAda(rewards)} of rewards` : ""}. Both go to the
                      new address too.
                    </span>
                  </span>
                </label>
                {willUnstake && needsVoteFirst ? (
                  <p className="text-sm text-base-content/65">
                    One signature more than usual: Cardano only pays the {formatAda(rewards)} of rewards out once the wallet has decided about its voting rights. So the first
                    transaction chooses &quot;do not take part&quot;, and when it is confirmed, which takes a minute or two, the wallet is emptied.
                  </p>
                ) : null}
                {willUnstake ? (
                  <Notice tone="warning">
                    {lastRewardsAt ? (
                      <p>
                        <span className="font-semibold">Rewards still on their way would be lost.</span> Cardano credits rewards with a delay, the last ones for this wallet by{" "}
                        {lastRewardsAt}. If the stake key is deregistered before that, they go to the treasury of Cardano. To keep them, untick the box and empty the wallet now. After that
                        date send about 3 ₳ back to it for the fee, and empty it here once more with the box ticked.
                        {rewards > 0 ? ` The ${formatAda(rewards)} of rewards that are already there wait in the old wallet until then.` : ""}
                      </p>
                    ) : null}
                    {lastRewardsAt ? (
                      <p className="mt-2">
                        Did you already empty this wallet here and wait until the date you were given then? Then go ahead, the date above is only about the little that the few ₳ you sent back and the waiting rewards would still earn.
                      </p>
                    ) : null}
                    <p className={lastRewardsAt ? "mt-2" : ""}>
                      Did you submit a governance action with this wallet that is still open? Then stay registered until its deposit is back, or the deposit goes to the treasury as well.
                    </p>
                    <p className="mt-2">
                      Do you run a stake pool that pays its rewards to this wallet? Then stay registered until the pool has retired, its deposit is back and its last rewards have arrived, three
                      epochs after it retired. No date shown here covers that.
                    </p>
                  </Notice>
                ) : null}
              </div>
            ) : null}

            <p className="text-sm text-base-content/65">
              About <span className="text-brand inline-block text-base font-semibold">{formatAda(arriving)}</span> arrive at the new address, less the transaction fee of about 0.2 ₳. What is locked in a timelock stays where it is until you take it
              back.
            </p>
          </>
        )}

        {progress ? (
          <Notice>
            {progress.preparing === "sign"
              ? "Step 1: sign the choice about the voting rights"
              : progress.preparing === "confirming"
                ? "Step 1 is sent, waiting for its confirmation. Keep this page open"
                : progress.preparing === "wallet"
                  ? "Step 1 is confirmed, waiting until your wallet shows it"
                  : `Waiting for your signature, ${progress.remaining} UTxO${progress.remaining === 1 ? "" : "s"} left to move`}
          </Notice>
        ) : null}

        <div>
          <button className="btn btn-primary" disabled={!current || utxos.length === 0 || !targetAddress || Boolean(targetError) || sending} onClick={send}>
            {sending ? <span className="loading loading-spinner loading-sm" /> : null}
            Send everything
          </button>
        </div>
      </div>
    </div>
  );
}

export default function MoveWallet() {
  return <ConnectWallet message="Connect the wallet you want to empty.">{(wallet) => <Move wallet={wallet} />}</ConnectWallet>;
}
