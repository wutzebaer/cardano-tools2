"use client";

import { useBrowserFormat } from "@components/useBrowserFormat";
import { assetKey, assetsInUtxos, lovelaceInUtxos, WalletAsset } from "@cardano/assets";
import { getOwnedPools } from "@cardano/dbsync";
import { distribute, NotEnoughFundsError, RewardPosition, RewardToken } from "@cardano/distribution";
import { currentEpoch, explorerTxUrl, IS_MAINNET } from "@cardano/network";
import Link from "next/link";
import { batchPositions, DistributionProgress, minLovelaceForOutput, sendRewards } from "@cardano/rewards";
import { walletUtxos } from "@cardano/transaction";
import { adaToLovelace, formatAda, formatNumber, shortenId } from "@cardano/format";
import { utf8Length } from "@cardano/hex";
import { isPoolId } from "@cardano/validation";
import ConnectWallet from "@components/ConnectWallet";
import TokenSelect from "@components/TokenSelect";
import TxResult from "@components/TxResult";
import { ExternalLink, Field, inputClass, Notice, secondaryButtonClass, StepNumber, Clearable } from "@components/ui";
import { ConnectedWallet } from "@components/useWallet";
import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useHandles } from "@components/useHandles";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { LoadedStakers, loadStakers } from "./loadStakers";
import { Pool, resolvePool } from "./rewardsFormLogic";

/** Mainnet has stake snapshots since Shelley started in epoch 208. */
const FIRST_STAKE_EPOCH = IS_MAINNET ? 208 : 0;
const MESSAGE_MAX_BYTES = 64;
const VISIBLE_ROWS = 200;

interface TokenRow {
  key: string;
  amount: string;
}

/** A distribution as it was started: what it sends stays the same until all of it is sent, whatever the form says by then. */
interface Run {
  wallet: ConnectedWallet;
  batches: RewardPosition[][];
  message: string;
  /** Stakers that get a share */
  recipients: number;
  /** Hashes of the transactions that are sent, one per batch from the first on */
  sent: string[];
}

function Rewards({ wallet, pools }: { wallet: ConnectedWallet; pools: Pool[] }) {
  useBrowserFormat();
  // null until the user types: until then the field shows the pool whose pledge this wallet is, if it is one
  // a link, e.g. of an AI agent, can fill the form in: /rewards?pool=TOOLS&ada=500&message=Thanks
  const params = useSearchParams();
  const number = (key: string) => (/^\d+(\.\d+)?$/.test(params.get(key) ?? "") ? params.get(key)! : null);
  const [typedPool, setPoolInput] = useState<string | null>(params.get("pool")?.trim().slice(0, 64) || null);
  const [owned, setOwned] = useState<{ wallet: ConnectedWallet; pools: string[] } | null>(null);
  const [epoch, setEpoch] = useState(() => number("epoch") ?? `${currentEpoch()}`);
  // a retired pool: its delegators that are still on it, the list of retired pools links here with it
  const [stranded, setStranded] = useState(params.get("stranded") === "1");
  const [minStake, setMinStake] = useState(number("minStake") ?? "1000");
  const [ada, setAda] = useState(number("ada") ?? "");
  const [tokenRows, setTokenRows] = useState<TokenRow[]>([]);
  const [message, setMessage] = useState(params.get("message")?.slice(0, MESSAGE_MAX_BYTES) ?? "");
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState<{ key: string; data: LoadedStakers } | null>(null);
  /** The read that failed last, and how often the user asked to try again */
  const [failed, setFailed] = useState<{ wanted: string; attempt: number } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [funds, setFunds] = useState<{ wallet: ConnectedWallet; lovelace: bigint; assets: WalletAsset[] } | null>(null);
  const [progress, setProgress] = useState<DistributionProgress | null>(null);
  const [sending, setSending] = useState(false);
  const [run, setRun] = useState<Run | null>(null);

  useEffect(() => {
    let cancelled = false;
    walletUtxos(wallet.connection).then((utxos) => {
      if (!cancelled) setFunds({ wallet, lovelace: lovelaceInUtxos(utxos), assets: assetsInUtxos(utxos) });
    });
    return () => {
      cancelled = true;
    };
  }, [wallet]);

  const walletFunds = funds?.wallet === wallet ? funds : null;
  const walletTokens = useMemo(() => walletFunds?.assets ?? [], [walletFunds]);
  const walletAssets = useMemo(() => new Map(walletTokens.map((asset) => [assetKey(asset.policyId, asset.name), asset])), [walletTokens]);

  // The ticker is the value where it names exactly one pool; a ticker several pools share cannot be resolved and keeps the pool id.
  // Firefox shows and searches only the label, Chrome shows value and label: the label starts with the ticker,
  // and carries the pool id only where the ticker alone does not say which pool.
  const poolOptions = useMemo(() => {
    const tickerCount = new Map<string, number>();
    for (const pool of pools) {
      const ticker = pool.tickerName?.trim().toLowerCase();
      if (ticker) tickerCount.set(ticker, (tickerCount.get(ticker) ?? 0) + 1);
    }
    return pools.map((pool) => {
      const ticker = pool.tickerName?.trim();
      const unique = ticker && !isPoolId(ticker) && tickerCount.get(ticker.toLowerCase()) === 1;
      if (unique) return { poolHash: pool.poolHash, value: ticker, label: ticker };
      return { poolHash: pool.poolHash, value: pool.poolHash, label: ticker && !isPoolId(ticker) ? `${ticker} · ${pool.poolHash}` : pool.poolHash };
    });
  }, [pools]);

  useEffect(() => {
    let cancelled = false;
    getOwnedPools(wallet.stakeAddress).then(
      (owner) => {
        if (!cancelled) setOwned({ wallet, pools: owner });
      },
      () => undefined
    );
    return () => {
      cancelled = true;
    };
  }, [wallet]);

  // an operator distributes to the stakers of the own pool: the field names it as the list of pools would
  const ownPool = owned?.wallet === wallet ? poolOptions.find((option) => owned.pools.includes(option.poolHash)) : undefined;
  const poolInput = typedPool ?? ownPool?.value ?? "";
  const poolHash = resolvePool(poolInput, pools);
  const epochNo = Number(epoch);
  // The stakers are read as soon as pool and epoch are named, a moment after the last keystroke.
  const wanted = poolHash && (stranded || (epochNo >= FIRST_STAKE_EPOCH && epochNo <= currentEpoch())) ? `${poolHash}|${stranded ? "stranded" : epochNo}` : null;
  const stakersCurrent = loaded && loaded.key === wanted ? loaded.data : null;
  useEffect(() => {
    if (!wanted) return;
    const [pool, epochText] = wanted.split("|");
    let cancelled = false;
    const timer = setTimeout(() => {
      loadStakers(pool, epochText === "stranded" ? 0 : Number(epochText), epochText === "stranded").then(
        (data) => {
          if (cancelled) return;
          setLoaded({ key: wanted, data });
          // the pledge is the operator's own stake: left out to begin with, a tick brings it back
          setExcluded(new Set(data.owners.filter((owner) => data.stakers.some((staker) => staker.stakeAddress === owner))));
        },
        () => {
          if (!cancelled) setFailed({ wanted, attempt });
        }
      );
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [wanted, attempt]);
  const loadFailed = failed != null && failed.wanted === wanted && failed.attempt === attempt;

  const tokens = useMemo(
    (): RewardToken[] =>
      tokenRows.flatMap((row) => {
        const asset = walletAssets.get(row.key);
        return asset && /^\d+$/.test(row.amount) && BigInt(row.amount) > 0n ? [{ policyId: asset.policyId, name: asset.name, amount: BigInt(row.amount) }] : [];
      }),
    [tokenRows, walletAssets]
  );
  const tokenErrors = tokenRows.map((row) => {
    const asset = walletAssets.get(row.key);
    if (!asset) return "Select a token";
    if (!/^\d+$/.test(row.amount) || BigInt(row.amount) <= 0n) return "Whole number ≥ 1";
    return BigInt(row.amount) > asset.quantity ? `Only ${asset.quantity} in wallet` : undefined;
  });

  const lovelace = adaToLovelace(ada);
  const minStakeLovelace = adaToLovelace(minStake);
  const messageBytes = utf8Length(message.trim());

  const eligible = useMemo(
    () => (stakersCurrent?.stakers ?? []).filter((staker) => BigInt(staker.amount) > minStakeLovelace).sort((a, b) => b.amount - a.amount),
    [stakersCurrent, minStakeLovelace]
  );
  const handles = useHandles(eligible.slice(0, VISIBLE_ROWS).map((staker) => staker.stakeAddress));

  const distribution = useMemo((): { positions: RewardPosition[]; error?: string } => {
    const stakers = eligible.filter((staker) => !excluded.has(staker.stakeAddress)).map((staker) => ({ ...staker, amount: BigInt(staker.amount) }));
    if (stakers.length === 0 || lovelace === 0n) {
      return { positions: [] };
    }
    try {
      return { positions: distribute(stakers, { lovelace, tokens }, minLovelaceForOutput) };
    } catch (error) {
      if (error instanceof NotEnoughFundsError) {
        return { positions: [], error: `Every staker needs a minimum output, distribute at least ${formatAda(Number(error.required))}.` };
      }
      throw error;
    }
  }, [eligible, excluded, lovelace, tokens]);

  const positionByStake = useMemo(() => new Map(distribution.positions.map((position) => [position.stakeAddress, position])), [distribution]);
  const batches = useMemo(() => batchPositions(distribution.positions), [distribution]);

  const exceedsWallet = walletFunds != null && lovelace > walletFunds.lovelace;
  // the distribution of this wallet that is under way or stopped; one of a wallet connected before is not this wallet's to finish
  const ownRun = run?.wallet === wallet ? run : null;
  // while a distribution is unfinished only its rest can be sent, a new one would pay the first stakers again
  const canSend = distribution.positions.length > 0 && tokenErrors.every((error) => !error) && messageBytes <= MESSAGE_MAX_BYTES && !exceedsWallet && !sending && ownRun == null;

  // a distribution that stopped on the way: some of its transactions are sent, the rest is still to be signed
  const stopped = ownRun != null && !sending && ownRun.sent.length > 0 && ownRun.sent.length < ownRun.batches.length ? ownRun : null;

  /** Sends what is left of a distribution, which is all of it for a new one. What is sent stays sent, whatever happens after. */
  const sendRest = async (current: Run) => {
    let sent = current.sent;
    setSending(true);
    try {
      await sendRewards(
        wallet.connection,
        current.batches,
        current.message,
        (next) => {
          sent = next.txHashes;
          setProgress(next);
        },
        current.sent
      );
    } finally {
      // kept as they were sent, not as the form stands now: sending them again would pay their stakers twice
      setRun(sent.length > 0 ? { ...current, sent } : null);
      setSending(false);
      if (sent.length < current.batches.length) setProgress(null);
    }
  };

  const send = () => {
    const recipients = distribution.positions.length;
    if (!confirm(`Send ${formatAda(Number(lovelace))} to ${recipients} stakers in ${batches.length} transaction${batches.length === 1 ? "" : "s"}?`)) return;
    return sendRest({ wallet, batches, message, recipients, sent: [] });
  };

  if (progress?.state === "done") {
    return (
      <TxResult
        title="Rewards sent"
        txHashes={progress.txHashes}
        onReset={() => {
          setProgress(null);
          setRun(null);
        }}
        resetLabel="Distribute again"
      >
        <p className="text-sm text-base-content/65">
          {ownRun?.recipients ?? distribution.positions.length} {stranded ? "addresses still on the retired pool" : `stakers of epoch ${epochNo}`} received their share.
        </p>
      </TxResult>
    );
  }

  const toggleExcluded = (stakeAddress: string) => {
    const next = new Set(excluded);
    if (!next.delete(stakeAddress)) next.add(stakeAddress);
    setExcluded(next);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="surface grid gap-4 p-5 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <h3 className="flex items-center gap-3 text-base font-semibold tracking-tight sm:col-span-2">
          <StepNumber>1</StepNumber>
          Pool
        </h3>
        <Field label="Pool id or ticker" error={poolHash || !poolInput.trim() ? undefined : "Unknown pool"}>
          <Clearable value={poolInput} onClear={() => setPoolInput("")}>
            <input className={`${inputClass} font-mono text-xs`} value={poolInput} onChange={(e) => setPoolInput(e.target.value)} list="pool-tickers" placeholder="Ticker or pool1…" />
          </Clearable>
          <datalist id="pool-tickers">
            {poolOptions.map((option) => (
              <option key={option.poolHash} value={option.value}>
                {option.label}
              </option>
            ))}
          </datalist>
        </Field>
        <Field label="Epoch" hint={stranded ? "Not used: the shares follow the ADA the addresses hold now" : "Stake snapshot the shares are based on"}>
          <input className={inputClass} type="number" min={FIRST_STAKE_EPOCH} max={currentEpoch()} value={epoch} disabled={stranded} onChange={(e) => setEpoch(e.target.value)} />
        </Field>
        <label className="flex cursor-pointer items-start gap-3 text-sm sm:col-span-2">
          <input type="checkbox" className="checkbox checkbox-sm mt-0.5" checked={stranded} onChange={(e) => setStranded(e.target.checked)} />
          <span>
            Retired pool: only the addresses still delegated to it, with the ADA they hold now
            <span className="block text-xs text-base-content/55">
              They earn nothing there. A message with a small amount reaches them in their wallet. See all on <Link href="/retired-pools" className="link">retired pools</Link>.
            </span>
          </span>
        </label>
        {wanted && !stakersCurrent ? (
          <div className="flex items-center gap-3 text-sm text-base-content/55 sm:col-span-2">
            {loadFailed ? (
              <>
                <span className="text-error">The stakers could not be read.</span>
                <button className="btn btn-sm border-line bg-base-300" onClick={() => setAttempt(attempt + 1)}>
                  Try again
                </button>
              </>
            ) : (
              <>
                <span className="loading loading-spinner loading-xs" />
                Reading the stakers…
              </>
            )}
          </div>
        ) : null}
      </div>

      <div className="surface flex flex-col gap-4 p-5">
        <h3 className="flex items-center gap-3 text-base font-semibold tracking-tight">
          <StepNumber>2</StepNumber>
          What to distribute
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[14rem_12rem_minmax(0,1fr)]">
          <Field
            label="₳ to distribute"
            error={exceedsWallet ? "More than in wallet" : undefined}
            hint={walletFunds ? `${formatAda(Number(walletFunds.lovelace))} in wallet, transaction fees come on top` : undefined}
          >
            <input className={inputClass} type="number" min="0" step="1" value={ada} onChange={(e) => setAda(e.target.value)} placeholder="100" />
          </Field>
          <Field label="Minimum ₳ delegated" hint="Who stakes less gets no share">
            <input className={inputClass} type="number" min="0" value={minStake} onChange={(e) => setMinStake(e.target.value)} />
          </Field>
          <Field label={`Message (optional, ${messageBytes}/${MESSAGE_MAX_BYTES} bytes)`} error={messageBytes > MESSAGE_MAX_BYTES ? "Too long" : undefined} className="sm:col-span-2 lg:col-span-1">
            <input className={inputClass} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Thank you for staking with us" />
          </Field>
        </div>

        {tokenRows.map((row, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-start">
            <TokenSelect assets={walletTokens} value={row.key} onChange={(key) => setTokenRows(tokenRows.map((other, i) => (i === index ? { ...other, key } : other)))} />
            <div className="flex flex-col gap-1">
              <input
                className={inputClass}
                type="number"
                min="1"
                placeholder="Amount (smallest unit)"
                value={row.amount}
                onChange={(e) => setTokenRows(tokenRows.map((other, i) => (i === index ? { ...other, amount: e.target.value } : other)))}
              />
              {tokenErrors[index] ? <span className="text-[11px] text-error">{tokenErrors[index]}</span> : null}
            </div>
            <button type="button" className="btn btn-ghost btn-square text-base-content/45 hover:text-error" onClick={() => setTokenRows(tokenRows.filter((_, i) => i !== index))} aria-label="Remove token">
              <XMarkIcon className="size-4" />
            </button>
          </div>
        ))}
        <button type="button" className={`${secondaryButtonClass} w-fit`} onClick={() => setTokenRows([...tokenRows, { key: "", amount: "" }])} disabled={walletAssets.size === 0}>
          <PlusIcon className="size-4" />
          Add token
        </button>
      </div>

      {distribution.error ? <Notice tone="warning">{distribution.error}</Notice> : null}

      {stopped ? (
        <Notice tone="warning">
          <div className="flex flex-col gap-3">
            <p>
              The distribution stopped on the way: {stopped.sent.length} of {stopped.batches.length} transactions {stopped.sent.length === 1 ? "is" : "are"} sent, and the stakers in{" "}
              {stopped.sent.length === 1 ? "it" : "them"} have their share. Send only the rest. It goes out as it was started, changes to the form above do not count for it. If the last error came
              right after a signature, check in your wallet first that this transaction did not go out.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn btn-primary btn-sm" onClick={() => sendRest(stopped)}>
                Send the remaining {stopped.batches.length - stopped.sent.length}
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  if (confirm("Give up the rest of this distribution?\n\nThe stakers of the transactions that were not sent get nothing. What is sent stays sent.")) setRun(null);
                }}
              >
                Give up the rest
              </button>
              {stopped.sent.map((txHash, index) => (
                <ExternalLink key={txHash} href={explorerTxUrl(txHash)}>
                  Transaction {index + 1}
                </ExternalLink>
              ))}
            </div>
          </div>
        </Notice>
      ) : null}

      {stakersCurrent ? (
        <div className="surface flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h3 className="flex items-center gap-3 text-base font-semibold tracking-tight">
                <StepNumber>3</StepNumber>
                Distribute
              </h3>
              <p className="text-sm text-base-content/65">
                {/* counted, not subtracted: an excluded address below the minimum stake is not in the list */}
                {eligible.filter((staker) => !excluded.has(staker.stakeAddress)).length} of {stakersCurrent.stakers.length} {stranded ? "addresses still on this retired pool" : `stakers in epoch ${epochNo}`} get a share
                {distribution.positions.length > 0 ? ` · ${batches.length} transaction${batches.length === 1 ? "" : "s"}` : ""}
              </p>
            </div>
            <button className="btn btn-primary" disabled={!canSend} onClick={send}>
              {sending ? <span className="loading loading-spinner loading-sm" /> : null}
              Distribute
            </button>
          </div>

          {progress && sending ? (
            <Notice>
              Transaction {progress.batch} of {progress.batches}: {progress.state === "signing" ? "waiting for your signature" : "sent, waiting for your wallet to pick it up before the next one"}
            </Notice>
          ) : null}

          {eligible.length === 0 ? (
            <p className="text-sm text-base-content/55">{stranded ? "No addresses with ADA are still delegated to this pool, or it has not retired." : "No stakers found for this pool, epoch and minimum stake."}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="table table-sm">
                <thead>
                  <tr className="text-xs text-base-content/55">
                    <th>Staker</th>
                    <th className="text-right">Stake</th>
                    <th className="text-right">Share</th>
                    <th className="text-right">Receives</th>
                    <th className="text-right">Exclude</th>
                  </tr>
                </thead>
                <tbody>
                  {eligible.slice(0, VISIBLE_ROWS).map((staker) => {
                    const position = positionByStake.get(staker.stakeAddress);
                    return (
                      <tr key={staker.stakeAddress} className={excluded.has(staker.stakeAddress) ? "opacity-40" : ""}>
                        <td className={handles[staker.stakeAddress] ? "text-sm" : "font-mono text-xs"} title={staker.stakeAddress}>
                          {/* in a new tab: the form with what is typed into it stays open */}
                          <Link href={`/my?address=${staker.stakeAddress}`} target="_blank" className="hover:text-primary hover:underline">
                            {handles[staker.stakeAddress] ? `$${handles[staker.stakeAddress]}` : shortenId(staker.stakeAddress, 10)}
                          </Link>
                          {stakersCurrent.owners.includes(staker.stakeAddress) ? <span className="ml-2 rounded-full border border-line px-2 py-0.5 font-sans text-[10px] tracking-wide text-base-content/65 uppercase">pledge</span> : null}
                        </td>
                        <td className="text-right tabular-nums">{formatAda(staker.amount)}</td>
                        <td className="text-right tabular-nums">{position ? `${formatNumber(position.share * 100)} %` : ""}</td>
                        <td className="text-right tabular-nums">
                          {position ? formatAda(Number(position.lovelace)) : ""}
                          {position && position.tokens.size > 0 ? <span className="text-base-content/55"> + {[...position.tokens.values()].map((amount) => `${amount}`).join(" / ")}</span> : null}
                        </td>
                        <td className="text-right">
                          <input
                            type="checkbox"
                            className="checkbox checkbox-xs"
                            checked={excluded.has(staker.stakeAddress)}
                            onChange={() => toggleExcluded(staker.stakeAddress)}
                            aria-label={`Exclude ${staker.stakeAddress}`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {eligible.length > VISIBLE_ROWS ? <p className="px-3 py-2 text-xs text-base-content/45">Showing the {VISIBLE_ROWS} largest of {eligible.length} stakers, all of them are paid.</p> : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default function RewardsForm({ pools }: { pools: Pool[] }) {
  return <ConnectWallet message="Connect the wallet that holds the ADA and tokens you want to distribute.">{(wallet) => (
        <Suspense>
          <Rewards wallet={wallet} pools={pools} />
        </Suspense>
      )}</ConnectWallet>;
}
