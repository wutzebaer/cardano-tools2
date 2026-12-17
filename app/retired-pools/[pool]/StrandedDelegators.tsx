"use client";

import { lovelaceInUtxos } from "@cardano/assets";
import { getReturnAddresses } from "@cardano/dbsync";
import { RewardPosition } from "@cardano/distribution";
import { adaToLovelace, formatAda, shortenId } from "@cardano/format";
import { utf8Length } from "@cardano/hex";
import { epochStartUnix, explorerTxUrl } from "@cardano/network";
import { batchPositions, DistributionProgress, minLovelaceForOutput, sendRewards } from "@cardano/rewards";
import { walletUtxos } from "@cardano/transaction";
import { MESSAGE_LINE_BYTES, messageLines } from "@cardano/txMessage";
import ConnectWallet from "@components/ConnectWallet";
import { LocalNumber } from "@components/LocalNumber";
import TxResult from "@components/TxResult";
import { ExternalLink, Field, inputClass, Notice } from "@components/ui";
import { useHandles } from "@components/useHandles";
import { ConnectedWallet } from "@components/useWallet";
import { ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/20/solid";
import Link from "next/link";
import { ReactNode, useEffect, useMemo, useState } from "react";
import type { StrandedDelegator } from "../retiredPools";

/** The retirement epoch of the addresses of a pool that has announced none */
const NOT_RETIRING = 0;
import { Dir, sortRows } from "../sorting";

const DAY = 24 * 60 * 60;
/** Who signed a transaction within this many days counts as active */
export const ACTIVE_DAYS = 180;
/** A few CIP-20 lines: long enough to say who writes and why, short enough to be read in a wallet */
const MESSAGE_MAX_BYTES = 4 * MESSAGE_LINE_BYTES;
/** The API resolves at most this many stake addresses per request */
const RETURN_ADDRESS_CHUNK = 5000;
const ACTIVITY_CHOICES = [
  { value: "", label: "Any time, or never" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
  { value: "180", label: "Last 180 days" },
  { value: "365", label: "Last year" },
  { value: "730", label: "Last 2 years" },
];

/** The table lists at most this many addresses: the filters and the sending work on all of them */
const ROWS_SHOWN = 500;

/** How long ago the retirement was that stranded an address */
const STRANDED_CHOICES = [
  { value: "", label: "Any time" },
  { value: "90", label: "Less than 90 days" },
  { value: "180", label: "Less than 180 days" },
  { value: "365", label: "Less than a year" },
  { value: "730", label: "Less than 2 years" },
];

/** A retired pool to filter by */
export interface PoolChoice {
  poolHash: string;
  label: string;
  ticker?: string | null;
}

/**
 * The message the sending starts with: it names the pool where all picked addresses were on the same one with a ticker,
 * and says what the chain says of the retirement. Empty for a pool that has announced none: the sender has to word that.
 */
function defaultMessage(ticker: string | null, recipients: StrandedDelegator[], now: number) {
  if (recipients.some((recipient) => recipient.retiringEpoch === NOT_RETIRING)) return "";
  const upcoming = recipients.filter((recipient) => epochStartUnix(recipient.retiringEpoch) > now).length;
  const pool = `Your stake pool ${ticker ? `${ticker} ` : ""}`;
  const what =
    upcoming === 0
      ? `${pool}retired, so your ADA earns no rewards anymore.`
      : upcoming === recipients.length
        ? `${pool}is retiring, then your ADA earns no rewards anymore.`
        : `${pool}retired or is about to: your ADA earns no rewards then.`;
  return `${what} Delegate again to keep earning, e.g. to the small pool TOOLS (0% margin), or find another one on cardano-tools.io/check`;
}

/** The columns to sort by, each with the direction it starts in */
const COLUMNS = { amount: "desc", active: "desc", address: "asc", since: "desc" } as const;
type Column = keyof typeof COLUMNS;
const VALUES: Record<Column, (delegator: StrandedDelegator) => string | number | null> = {
  amount: (delegator) => delegator.amount,
  active: (delegator) => delegator.lastTransaction,
  address: (delegator) => delegator.stakeAddress,
  since: (delegator) => delegator.retiringEpoch,
};

const ada = (lovelace: number) => (
  <>
    <LocalNumber value={Math.round(lovelace / 1_000_000)} /> ₳
  </>
);

/** How long ago, in the largest unit that fits: the date itself is in the tooltip */
function ago(seconds: number, now: number) {
  const days = Math.floor((now - seconds) / DAY);
  if (days < 1) return "today";
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  if (days < 365) return `${Math.floor(days / 30)} month${days < 60 ? "" : "s"} ago`;
  return `${Math.floor(days / 365)} year${days < 730 ? "" : "s"} ago`;
}

function Stat({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="surface flex flex-col gap-1 p-5">
      <p className="text-2xl font-semibold tracking-tight text-brand sm:text-3xl">{value}</p>
      <p className="text-sm text-base-content/65">{label}</p>
    </div>
  );
}

/**
 * The addresses stranded on a retired pool, or on all of them where `pools` are given and the pool is one filter among
 * the others: by ADA, by when their owner last signed a transaction and by how long ago the retirement was. The ones
 * picked get a small amount with a message from the connected wallet.
 */
export default function StrandedDelegators({
  delegators: loaded,
  now,
  pools,
  initialPool = "",
  floorAda = 0,
  ticker = null,
}: {
  delegators: StrandedDelegator[];
  now: number;
  /** The retired pools to filter by: given where the addresses are those of all pools */
  pools?: PoolChoice[];
  initialPool?: string;
  /** Addresses with less ADA than this are not loaded */
  floorAda?: number;
  /** The ticker of the pool, where the addresses are those of one pool */
  ticker?: string | null;
}) {
  const [minAda, setMinAda] = useState("");
  const [activeDays, setActiveDays] = useState("");
  const [pool, setPool] = useState(initialPool);
  const [strandedDays, setStrandedDays] = useState("");
  // what the pool and the time of the retirement leave: everything below counts and filters within these
  const delegators = useMemo(
    () => loaded.filter((delegator) => (!pool || delegator.poolHash === pool) && (!strandedDays || now - epochStartUnix(delegator.retiringEpoch) < Number(strandedDays) * DAY)),
    [loaded, pool, strandedDays, now]
  );
  const tickers = useMemo(() => new Map((pools ?? []).map((choice) => [choice.poolHash, choice.ticker ?? null])), [pools]);
  const poolLabels = useMemo(() => new Map((pools ?? []).map((choice) => [choice.poolHash, choice.label])), [pools]);
  const showPool = pools != null && !pool;
  const [sorting, setSorting] = useState<{ key: Column; dir: Dir }>({ key: "amount", dir: "desc" });
  const [excluded, setExcluded] = useState<Set<string>>(new Set());

  const isActive = (delegator: StrandedDelegator) => delegator.lastTransaction != null && now - delegator.lastTransaction < ACTIVE_DAYS * DAY;
  const minLovelace = Number(adaToLovelace(minAda));
  // the addresses the activity filter lets through, the largest first: the minimum is a cut in this list
  const activeEnough = useMemo(
    () =>
      delegators
        .filter((delegator) => !activeDays || (delegator.lastTransaction != null && now - delegator.lastTransaction < Number(activeDays) * DAY))
        .sort((a, b) => b.amount - a.amount),
    [delegators, activeDays, now]
  );
  const filtered = useMemo(() => activeEnough.filter((delegator) => delegator.amount >= minLovelace), [activeEnough, minLovelace]);
  const sorted = useMemo(() => sortRows(filtered, sorting.dir, VALUES[sorting.key]), [filtered, sorting]);
  const handles = useHandles(sorted.slice(0, ROWS_SHOWN).map((delegator) => delegator.stakeAddress));
  // a pool that retired more than once: which retirement stranded an address
  const goesOn = delegators.some((delegator) => delegator.retiringEpoch === NOT_RETIRING);
  const severalRetirements = new Set(delegators.map((delegator) => delegator.retiringEpoch)).size > 1;
  const recipients = useMemo(() => filtered.filter((delegator) => !excluded.has(delegator.stakeAddress)), [filtered, excluded]);
  // the ticker the message names: only where all picked addresses were on the same pool
  const recipientPools = new Set(recipients.map((delegator) => delegator.poolHash));
  const recipientTicker = pools == null ? ticker : recipientPools.size === 1 ? (tickers.get([...recipientPools][0]) ?? null) : null;
  const totalLovelace = delegators.reduce((sum, delegator) => sum + delegator.amount, 0);
  const pickedLovelace = recipients.reduce((sum, delegator) => sum + delegator.amount, 0);
  const share = (lovelace: number) => (totalLovelace > 0 ? (lovelace / totalLovelace) * 100 : 0);
  const filteredShare = share(filtered.reduce((sum, delegator) => sum + delegator.amount, 0));
  const reachable = share(activeEnough.reduce((sum, delegator) => sum + delegator.amount, 0));

  /** The minimum that reaches a share of the pool's ADA with the fewest addresses: the largest ones until it is reached */
  const reachShare = (percent: number) => {
    const target = (percent / 100) * totalLovelace;
    let reached = 0;
    for (const delegator of activeEnough) {
      reached += delegator.amount;
      if (reached >= target) {
        setMinAda(String(Math.floor(delegator.amount / 1_000_000)));
        return;
      }
    }
    setMinAda("");
  };

  const toggleExcluded = (stakeAddress: string) => {
    const next = new Set(excluded);
    if (!next.delete(stakeAddress)) next.add(stakeAddress);
    setExcluded(next);
  };

  const header = (column: Column, label: string, align?: "right") => {
    const active = sorting.key === column;
    const Icon = sorting.dir === "asc" ? ChevronUpIcon : ChevronDownIcon;
    return (
      <th className={align === "right" ? "text-right" : undefined} aria-sort={active ? (sorting.dir === "asc" ? "ascending" : "descending") : undefined}>
        <button
          type="button"
          className={`inline-flex items-center gap-1 hover:text-primary ${active ? "text-base-content" : ""}`}
          onClick={() => setSorting({ key: column, dir: active ? (sorting.dir === "asc" ? "desc" : "asc") : COLUMNS[column] })}
        >
          {label}
          {active ? <Icon className="h-3.5 w-3.5" /> : null}
        </button>
      </th>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-3 sm:grid-cols-3">
        <Stat value={<LocalNumber value={delegators.length} />} label={goesOn ? "addresses with ADA delegate to it" : "stranded addresses with ADA"} />
        <Stat value={ada(delegators.reduce((sum, delegator) => sum + delegator.amount, 0))} label={goesOn ? "on these addresses" : "earn nothing there"} />
        <Stat value={<LocalNumber value={delegators.filter(isActive).length} />} label={`signed a transaction in the last ${ACTIVE_DAYS} days`} />
      </section>

      <section className="surface grid gap-4 p-5 sm:grid-cols-2">
        {pools ? (
          <>
            <Field label="Retired pool">
              <select className={inputClass} value={pool} onChange={(e) => setPool(e.target.value)}>
                <option value="">All retired pools</option>
                {pools.map((choice) => (
                  <option key={choice.poolHash} value={choice.poolHash}>
                    {choice.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Pool retired">
              <select className={inputClass} value={strandedDays} onChange={(e) => setStrandedDays(e.target.value)}>
                {STRANDED_CHOICES.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.label}
                  </option>
                ))}
              </select>
            </Field>
          </>
        ) : null}
        <Field label="Minimum ₳ on the address" hint={floorAda > 0 ? `Addresses with less than ${floorAda.toLocaleString("en-US")} ₳ are not loaded here` : undefined}>
          <input className={inputClass} type="number" min="0" value={minAda} onChange={(e) => setMinAda(e.target.value)} placeholder="0" />
        </Field>
        <Field label="Own transaction in">
          <select className={inputClass} value={activeDays} onChange={(e) => setActiveDays(e.target.value)}>
            {ACTIVITY_CHOICES.map((choice) => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex flex-col gap-1.5 text-sm sm:col-span-2">
          <span className="flex justify-between gap-3 text-base-content/65">
            <span>Share of {pools ? "this" : "the pool's"} ADA to reach, with as few addresses as possible</span>
            <span className="font-semibold text-base-content tabular-nums">{Math.round(filteredShare)} %</span>
          </span>
          <input
            type="range"
            className="range range-primary range-sm"
            min={0}
            max={100}
            step={1}
            value={Math.round(filteredShare)}
            onChange={(e) => reachShare(Math.min(Number(e.target.value), reachable))}
            aria-label="Share of the ADA to reach"
          />
          {reachable < 99.5 ? (
            <span className="text-xs text-base-content/45">With this activity filter at most {Math.round(reachable)} % can be reached.</span>
          ) : null}
        </label>
        <p className="text-sm text-base-content/65 sm:col-span-2">
          <LocalNumber value={recipients.length} /> of <LocalNumber value={delegators.length} /> addresses picked, holding {ada(pickedLovelace)}:{" "}
          <span className="font-semibold text-base-content"><LocalNumber value={totalLovelace > 0 ? Math.round((pickedLovelace / totalLovelace) * 1000) / 10 : 0} /> %</span> of the ADA {goesOn ? "of these delegators" : pools && !pool ? "stranded on these pools" : "stranded on this pool"}.
        </p>
      </section>

      <section id="send" className="surface flex scroll-mt-20 flex-col gap-4 p-5">
        <h3 className="text-base font-semibold tracking-tight">Send them a message</h3>
        <p className="text-sm text-base-content/65">
          Each picked address gets a small amount with your message, which their wallet shows with the transaction. Addresses whose owner signed nothing for years probably never read it.
        </p>
        <ConnectWallet message="Connect the wallet that pays the small amounts.">{(wallet) => <Sender wallet={wallet} recipients={recipients} suggestion={defaultMessage(recipientTicker, recipients, now)} />}</ConnectWallet>
      </section>

      <div className="surface p-2 sm:p-4">
        <div className="overflow-x-auto">
          <table className="table table-sm">
            <thead>
              <tr className="text-xs text-base-content/55">
                {header("address", "Stake address")}
                {showPool ? <th>Pool</th> : null}
                {header("amount", "ADA", "right")}
                {header("active", "Last own transaction", "right")}
                {severalRetirements ? header("since", "Stranded since", "right") : null}
                <th className="text-right">Leave out</th>
              </tr>
            </thead>
            <tbody>
              {sorted.slice(0, ROWS_SHOWN).map((delegator) => (
                <tr key={delegator.stakeAddress} className={excluded.has(delegator.stakeAddress) ? "opacity-40" : isActive(delegator) ? "" : "text-base-content/55"}>
                  <td className={handles[delegator.stakeAddress] ? "text-sm" : "font-mono text-xs"} title={delegator.stakeAddress}>
                    <Link href={`/my?address=${delegator.stakeAddress}`} target="_blank" className="hover:text-primary hover:underline">
                      {handles[delegator.stakeAddress] ? `$${handles[delegator.stakeAddress]}` : shortenId(delegator.stakeAddress, 10)}
                    </Link>
                  </td>
                  {showPool ? (
                    <td className="max-w-40 truncate text-xs">
                      <button type="button" className="hover:text-primary hover:underline" title="Show only this pool" onClick={() => setPool(delegator.poolHash)}>
                        {poolLabels.get(delegator.poolHash) ?? shortenId(delegator.poolHash, 8)}
                      </button>
                    </td>
                  ) : null}
                  <td className="text-right whitespace-nowrap tabular-nums">{ada(delegator.amount)}</td>
                  <td className="text-right whitespace-nowrap" title={delegator.lastTransaction ? new Date(delegator.lastTransaction * 1000).toISOString().slice(0, 10) : undefined}>
                    {delegator.lastTransaction ? ago(delegator.lastTransaction, now) : "never"}
                  </td>
                  {severalRetirements ? <td className="text-right whitespace-nowrap">epoch {delegator.retiringEpoch}</td> : null}
                  <td className="text-right">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-xs"
                      checked={excluded.has(delegator.stakeAddress)}
                      onChange={() => toggleExcluded(delegator.stakeAddress)}
                      aria-label={`Leave out ${delegator.stakeAddress}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {sorted.length === 0 ? <p className="px-3 py-2 text-sm text-base-content/55">No address matches these filters.</p> : null}
          {sorted.length > ROWS_SHOWN ? (
            <p className="px-3 py-2 text-sm text-base-content/55">
              The first <LocalNumber value={ROWS_SHOWN} /> of <LocalNumber value={sorted.length} /> addresses are listed. The filters and the sending take all of them.
            </p>
          ) : null}
        </div>
      </div>
      <p className="text-xs text-base-content/45">
        The last own transaction is when the address last spent one of its outputs, so its owner signed it; ADA sent to it does not count. Greyed out: nothing signed in the last {ACTIVE_DAYS} days.{" "}
        {goesOn ? "Updated every hour." : "Updated once per epoch."}
      </p>
    </div>
  );
}

/** A sending as it was started: what it sends stays the same until all of it is sent, whatever the filters say by then. */
interface Run {
  wallet: ConnectedWallet;
  batches: RewardPosition[][];
  message: string;
  recipients: number;
  /** Hashes of the transactions that are sent, one per batch from the first on */
  sent: string[];
}

function Sender({ wallet, recipients, suggestion }: { wallet: ConnectedWallet; recipients: StrandedDelegator[]; suggestion: string }) {
  const [perAddress, setPerAddress] = useState("1");
  /** The message as typed: until then the default, which follows the pool of the picked addresses */
  const [typed, setTyped] = useState<string | null>(null);
  const message = typed ?? suggestion;
  const [funds, setFunds] = useState<{ wallet: ConnectedWallet; lovelace: bigint } | null>(null);
  /** Payment address per stake address, read for the picked ones */
  const [addresses, setAddresses] = useState<{ key: string; map: Map<string, string> } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [progress, setProgress] = useState<DistributionProgress | null>(null);
  const [sending, setSending] = useState(false);
  const [run, setRun] = useState<Run | null>(null);

  useEffect(() => {
    let cancelled = false;
    walletUtxos(wallet.connection).then((utxos) => {
      if (!cancelled) setFunds({ wallet, lovelace: lovelaceInUtxos(utxos) });
    });
    return () => {
      cancelled = true;
    };
  }, [wallet]);

  // the payment address a stake address receives at, read a moment after the filters stop changing
  const key = recipients.map((recipient) => recipient.stakeAddress).join(",");
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const stakeAddresses = key.split(",");
        const map = new Map<string, string>();
        for (let i = 0; i < stakeAddresses.length; i += RETURN_ADDRESS_CHUNK) {
          for (const { stakeAddress, address } of await getReturnAddresses(stakeAddresses.slice(i, i + RETURN_ADDRESS_CHUNK))) map.set(stakeAddress, address);
        }
        if (!cancelled) setAddresses({ key, map });
      } catch {
        if (!cancelled) setFailed(key);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key]);
  const addressMap = addresses?.key === key ? addresses.map : null;

  const lovelace = adaToLovelace(perAddress);
  const lines = messageLines(message);
  const messageBytes = utf8Length(lines.join(""));
  const positions = useMemo((): RewardPosition[] => {
    if (!addressMap || lovelace === 0n) return [];
    return recipients.flatMap((recipient) => {
      const address = addressMap.get(recipient.stakeAddress);
      if (!address) return [];
      const minimum = minLovelaceForOutput(address, new Map());
      return [{ stakeAddress: recipient.stakeAddress, address, stake: BigInt(recipient.amount), share: 0, lovelace: lovelace > minimum ? lovelace : minimum, tokens: new Map() }];
    });
  }, [recipients, addressMap, lovelace]);
  const batches = useMemo(() => batchPositions(positions), [positions]);
  const total = positions.reduce((sum, position) => sum + position.lovelace, 0n);

  const walletLovelace = funds?.wallet === wallet ? funds.lovelace : null;
  const exceedsWallet = walletLovelace != null && total > walletLovelace;
  const ownRun = run?.wallet === wallet ? run : null;
  const canSend = positions.length > 0 && lines.length > 0 && messageBytes <= MESSAGE_MAX_BYTES && !exceedsWallet && !sending && ownRun == null;
  const stopped = ownRun != null && !sending && ownRun.sent.length > 0 && ownRun.sent.length < ownRun.batches.length ? ownRun : null;

  /** Sends what is left of a sending, which is all of it for a new one. What is sent stays sent, whatever happens after. */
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
      // kept as they were sent, not as the filters stand now: sending them again would pay their addresses twice
      setRun(sent.length > 0 ? { ...current, sent } : null);
      setSending(false);
      if (sent.length < current.batches.length) setProgress(null);
    }
  };

  const send = () => {
    if (!confirm(`Send ${formatAda(Number(total))} to ${positions.length} addresses in ${batches.length} transaction${batches.length === 1 ? "" : "s"}?\n\nMessage:\n${lines.join("\n")}`)) return;
    return sendRest({ wallet, batches, message, recipients: positions.length, sent: [] });
  };

  if (progress?.state === "done") {
    return (
      <TxResult
        title="Message sent"
        txHashes={progress.txHashes}
        onReset={() => {
          setProgress(null);
          setRun(null);
        }}
        resetLabel="Send another"
      >
        <p className="text-sm text-base-content/65">{ownRun?.recipients ?? positions.length} addresses received your message.</p>
      </TxResult>
    );
  }

  const unknown = addressMap ? recipients.length - positions.length : 0;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-[12rem_minmax(0,1fr)]">
        <Field label="₳ per address" hint="At least the minimum an output needs, about 1 ₳">
          <input className={inputClass} type="number" min="1" step="0.1" value={perAddress} onChange={(e) => setPerAddress(e.target.value)} />
        </Field>
        <Field
          label={`Message (${messageBytes}/${MESSAGE_MAX_BYTES} bytes)`}
          error={messageBytes > MESSAGE_MAX_BYTES ? "Too long" : undefined}
          hint={`Stored in lines of up to ${MESSAGE_LINE_BYTES} bytes (CIP-20), split between words. Some wallets show only the first line: let it say what matters.`}
        >
          <textarea
            className={`${inputClass} h-auto min-h-20 py-2`}
            rows={3}
            value={message}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Your stake pool retired: your ADA earns no rewards until you delegate again."
          />
        </Field>
      </div>
      {lines.length > 1 ? (
        <ol className="flex list-inside list-decimal flex-col gap-0.5 font-mono text-xs text-base-content/65">
          {lines.map((line, index) => (
            <li key={index}>{line}</li>
          ))}
        </ol>
      ) : null}

      {stopped ? (
        <Notice tone="warning">
          <div className="flex flex-col gap-3">
            <p>
              The sending stopped on the way: {stopped.sent.length} of {stopped.batches.length} transactions {stopped.sent.length === 1 ? "is" : "are"} sent. Send only the rest, as it was started.
              If the last error came right after a signature, check in your wallet first that this transaction did not go out.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn btn-primary btn-sm" onClick={() => sendRest(stopped)}>
                Send the remaining {stopped.batches.length - stopped.sent.length}
              </button>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  if (confirm("Give up the rest of this sending?\n\nThe addresses of the transactions that were not sent get nothing. What is sent stays sent.")) setRun(null);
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

      {progress && sending ? (
        <Notice>
          Transaction {progress.batch} of {progress.batches}: {progress.state === "signing" ? "waiting for your signature" : "sent, waiting for your wallet to pick it up before the next one"}
        </Notice>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-base-content/65">
          {recipients.length === 0
            ? "No address picked."
            : !addressMap
              ? failed === key
                ? "The payment addresses could not be read. Change a filter to try again."
                : "Reading the payment addresses…"
              : `${formatAda(Number(total))} to ${positions.length} addresses in ${batches.length} transaction${batches.length === 1 ? "" : "s"}, fees on top${unknown > 0 ? ` · ${unknown} without a payment address left out` : ""}${walletLovelace != null ? ` · ${formatAda(Number(walletLovelace))} in wallet` : ""}`}
          {exceedsWallet ? <span className="text-error"> · more than in wallet</span> : null}
        </p>
        <button className="btn btn-primary" disabled={!canSend} onClick={send}>
          {sending ? <span className="loading loading-spinner loading-sm" /> : null}
          Send
        </button>
      </div>
    </div>
  );
}
