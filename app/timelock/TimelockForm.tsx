"use client";

import { useBrowserFormat } from "@components/useBrowserFormat";
import { assetKey, assetsInUtxos, lovelaceInUtxos, WalletAsset } from "@cardano/assets";
import { explorerTxUrl, IS_MAINNET, unixToSlot } from "@cardano/network";
import TelegramStart from "@components/TelegramStart";
import {
  findTimelocks,
  fundKeyAddress,
  hasKeyUtxo,
  isUnlockable,
  KEY_FUNDING_LOVELACE,
  lockFunds,
  LockedToken,
  minLockLovelace,
  Timelock,
  timelockAddress,
  timelockKey,
  timelockScriptJson,
  unlockDate,
  unlockFunds,
  waitForKeyUtxo,
} from "@cardano/timelock";
import { DAY_SECONDS, MAX_LOCK_DAYS, unlockTimeError } from "@cardano/timelockScript";
import { walletChangeAddress, walletUtxos } from "@cardano/transaction";
import { adaToLovelace, formatAda, formatLocalTime, shortenId } from "@cardano/format";
import { assetNameFromHex } from "@cardano/hex";
import ConnectWallet from "@components/ConnectWallet";
import TokenSelect from "@components/TokenSelect";
import TxResult from "@components/TxResult";
import { ExternalLink, Field, inputClass, Notice, secondaryButtonClass } from "@components/ui";
import { ConnectedWallet } from "@components/useWallet";
import { Address } from "@emurgo/cardano-serialization-lib-browser";
import { BellAlertIcon, LockClosedIcon, LockOpenIcon, PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";

interface TokenRow {
  key: string;
  amount: string;
}

/** Value of a `datetime-local` input for a time, in the browser's time zone. */
function toLocalInput(unix: number) {
  const date = new Date(unix * 1000);
  const pad = (value: number) => `${value}`.padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function tokenLabel(token: LockedToken) {
  return `${token.quantity} ${assetNameFromHex(token.name) || shortenId(token.policyId)}`;
}

function Timelocks({ wallet }: { wallet: ConnectedWallet }) {
  useBrowserFormat();
  const [now, setNow] = useState(() => Date.now() / 1000);
  // a link, e.g. of an AI agent, can fill the form in: /timelock?ada=100&until=2027-06-01T00:00:00Z, shown in the browser's time zone
  const params = useSearchParams();
  const [when, setWhen] = useState(() => {
    const until = Date.parse(params.get("until") ?? "");
    return Number.isFinite(until) ? toLocalInput(Math.floor(until / 1000)) : "";
  });
  const [ada, setAda] = useState(/^\d+(\.\d+)?$/.test(params.get("ada") ?? "") ? params.get("ada")! : "");
  const [tokenRows, setTokenRows] = useState<TokenRow[]>([]);
  const [funds, setFunds] = useState<{ wallet: ConnectedWallet; lovelace: bigint; assets: WalletAsset[]; changeAddress: Address } | null>(null);
  const [loaded, setLoaded] = useState<{ wallet: ConnectedWallet; locks: Timelock[] } | null>(null);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [result, setResult] = useState<{ title: string; txHash: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([walletUtxos(wallet.connection), walletChangeAddress(wallet.connection)]).then(([utxos, changeAddress]) => {
      if (!cancelled) setFunds({ wallet, lovelace: lovelaceInUtxos(utxos), assets: assetsInUtxos(utxos), changeAddress });
    });
    findTimelocks(wallet.stakeAddress, wallet.keyHashes).then((locks) => {
      if (!cancelled) setLoaded({ wallet, locks });
    });
    return () => {
      cancelled = true;
    };
  }, [wallet, reload]);

  // keeps "in the future" true to the minute and lets a lock open while the page is open
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() / 1000), 15_000);
    return () => clearInterval(timer);
  }, []);

  const walletFunds = funds?.wallet === wallet ? funds : null;
  const locks = loaded?.wallet === wallet ? loaded.locks : null;
  const walletTokens = useMemo(() => walletFunds?.assets ?? [], [walletFunds]);
  const walletAssets = useMemo(() => new Map(walletTokens.map((asset) => [assetKey(asset.policyId, asset.name), asset])), [walletTokens]);

  // a datetime-local value has no time zone, Date reads it in the browser's
  const pickedUnix = when ? Math.floor(new Date(when).getTime() / 1000) : undefined;
  const dateError = pickedUnix != null ? unlockTimeError(pickedUnix, now) : undefined;
  const unlockUnix = pickedUnix != null && !dateError ? pickedUnix : undefined;
  const unlockSlot = unlockUnix != null ? unixToSlot(unlockUnix) : undefined;

  const tokenErrors = tokenRows.map((row) => {
    const asset = walletAssets.get(row.key);
    if (!asset) return "Select a token";
    if (!/^\d+$/.test(row.amount) || BigInt(row.amount) <= 0n) return "Whole number ≥ 1";
    if (tokenRows.filter((other) => other.key === row.key).length > 1) return "Listed twice";
    return BigInt(row.amount) > asset.quantity ? `Only ${asset.quantity} in wallet` : undefined;
  });
  const tokensValid = tokenErrors.every((error) => !error);
  const tokens = useMemo(
    (): LockedToken[] =>
      tokenRows.flatMap((row) => {
        const asset = walletAssets.get(row.key);
        return asset && /^\d+$/.test(row.amount) && BigInt(row.amount) > 0n ? [{ policyId: asset.policyId, name: asset.name, quantity: BigInt(row.amount) }] : [];
      }),
    [tokenRows, walletAssets]
  );

  const typedLovelace = adaToLovelace(ada);
  // every output needs some ADA, tokens alone take the minimum along
  const minLovelace = useMemo(
    () => (walletFunds && unlockSlot != null && tokensValid ? minLockLovelace(walletFunds.changeAddress, wallet.keyHash, unlockSlot, tokens) : undefined),
    [walletFunds, unlockSlot, tokensValid, tokens, wallet.keyHash]
  );
  const lovelace = minLovelace != null && typedLovelace < minLovelace ? minLovelace : typedLovelace;
  const adaError = walletFunds && lovelace > walletFunds.lovelace ? "More than in wallet" : undefined;
  const somethingToLock = typedLovelace > 0n || tokens.length > 0;
  const canLock = unlockSlot != null && tokensValid && somethingToLock && !adaError && minLovelace != null && busy == null;

  const lockAddress = walletFunds && unlockSlot != null ? timelockAddress(walletFunds.changeAddress, wallet.keyHash, unlockSlot).to_bech32() : undefined;

  const lock = async () => {
    if (unlockSlot == null || unlockUnix == null) return;
    const what = [formatAda(Number(lovelace)), ...tokens.map(tokenLabel)].join(", ");
    if (!confirm(`Lock ${what} until ${formatLocalTime(new Date(unlockUnix * 1000))}?\n\nNobody can move it before that date, not even you, and it cannot be undone.`)) return;
    setBusy("lock");
    try {
      const txHash = await lockFunds(wallet.connection, wallet.keyHash, unlockSlot, lovelace, tokens);
      setResult({ title: "Lock submitted", txHash });
      setAda("");
      setTokenRows([]);
    } finally {
      setBusy(null);
    }
  };

  const unlock = async (lock: Timelock) => {
    setBusy(timelockKey(lock));
    try {
      // a wallet with many addresses signs only with the keys of the inputs: without ADA at the address of the lock's key
      // it would leave out the signature the script asks for
      if (!(await hasKeyUtxo(wallet.connection, lock.keyHash))) {
        const funding = formatAda(Number(KEY_FUNDING_LOVELACE));
        if (
          !confirm(
            `Your wallet holds no ADA at the address this lock belongs to, and would not sign for it.\n\nTaking it back takes two steps: first ${funding} move to that address of your own wallet, then the lock is taken back. Everything stays in your wallet, each step asks for a signature.`
          )
        ) {
          return;
        }
        setStep(`Step 1 of 2: sign the transfer of ${funding} to your own address`);
        await fundKeyAddress(wallet.connection, lock.keyHash);
        setStep("Step 1 of 2 is sent. Waiting until your wallet shows it, which can take a few minutes");
        await waitForKeyUtxo(wallet.connection, lock.keyHash);
        setStep("Step 2 of 2: sign the take back");
      }
      const txHash = await unlockFunds(wallet.connection, [lock]);
      setResult({ title: "Unlock submitted", txHash });
    } finally {
      setBusy(null);
      setStep(null);
    }
  };

  if (result) {
    return (
      <TxResult
        title={result.title}
        txHashes={[result.txHash]}
        onReset={() => {
          setResult(null);
          setLoaded(null);
          setReload(reload + 1);
        }}
        resetLabel="Back to my locks"
      >
        <p className="text-sm text-base-content/65">The list of your locks follows the chain, it shows the change a moment after the confirmation.</p>
      </TxResult>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Notice>
        A lock sends ADA and tokens to an address that only a key of your wallet can spend from, and only after the date you pick. There is no way to take them out
        earlier, and nobody can help if the date was a mistake. The locked ADA keeps counting for your stake delegation. Nothing is stored here: the locks are found on
        chain, with this wallet in any browser.
      </Notice>

      {IS_MAINNET ? (
        <div className="alert-card flex flex-col gap-4 rounded-box p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <span className="icon-brand flex size-11 shrink-0 items-center justify-center rounded-field">
              <BellAlertIcon className="size-5" />
            </span>
            <div>
              <h2 className="font-semibold tracking-tight">Get a message when a lock opens</h2>
              <p className="mt-0.5 text-sm text-base-content/65">
                The Telegram bot of this site writes within a few minutes of the date, for the locks you have now and for those you make later. It stores your Telegram chat and
                your stake address, nothing else, and watches the staking of this wallet as well.
              </p>
            </div>
          </div>
          <TelegramStart stakeAddress={wallet.stakeAddress}>Tell me on Telegram</TelegramStart>
        </div>
      ) : null}

      <div className="surface flex flex-col gap-4 p-5">
        <p className="section-label">New lock</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Locked until (your local time)" error={dateError} hint={`At most ${MAX_LOCK_DAYS} days ahead`}>
            <input
              className={inputClass}
              type="datetime-local"
              min={toLocalInput(now + 60)}
              max={toLocalInput(now + MAX_LOCK_DAYS * DAY_SECONDS)}
              value={when}
              onChange={(e) => setWhen(e.target.value)}
            />
          </Field>
          <Field
            label="₳ to lock"
            error={adaError}
            hint={
              minLovelace != null && typedLovelace < minLovelace && somethingToLock
                ? `Raised to ${formatAda(Number(minLovelace))}, the least this output can hold`
                : walletFunds
                  ? `${formatAda(Number(walletFunds.lovelace))} in wallet, the transaction fee comes on top`
                  : undefined
            }
          >
            <input className={inputClass} type="number" min="0" step="1" value={ada} onChange={(e) => setAda(e.target.value)} placeholder="0" />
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

        {lockAddress && unlockSlot != null ? (
          <details className="text-xs text-base-content/55">
            <summary className="cursor-pointer">Address and script of this lock</summary>
            <p className="mt-2 break-all font-mono">{lockAddress}</p>
            <pre className="mt-2 overflow-x-auto rounded-field bg-base-300 p-3 font-mono text-[11px]">{JSON.stringify(timelockScriptJson(wallet.keyHash, unlockSlot), null, 2)}</pre>
            <p className="mt-2">With this script and your wallet key the lock can be spent with any tool, also if this site is gone.</p>
          </details>
        ) : null}

        <div>
          <button className="btn btn-primary" disabled={!canLock} onClick={lock}>
            {busy === "lock" ? <span className="loading loading-spinner loading-sm" /> : <LockClosedIcon className="size-4" />}
            Lock
          </button>
        </div>
      </div>

      <div className="surface flex flex-col gap-4 p-5">
        <p className="section-label">My locks</p>
        {!locks ? (
          <div className="flex justify-center py-6">
            <span className="loading loading-spinner loading-md text-primary" />
          </div>
        ) : locks.length === 0 ? (
          <p className="text-sm text-base-content/55">This wallet has nothing locked.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {locks.map((lock) => {
              const key = timelockKey(lock);
              const open = isUnlockable(lock);
              return (
                <li key={key} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                  <div className="min-w-0">
                    <p className="text-brand text-sm font-semibold tabular-nums">
                      {formatAda(Number(lock.lovelace))}
                      {lock.tokens.length > 0 ? <span className="font-normal text-base-content/65"> + {lock.tokens.map(tokenLabel).join(", ")}</span> : null}
                    </p>
                    <p className="text-xs text-base-content/55">
                      {open ? "Unlocked since" : "Locked until"} {formatLocalTime(unlockDate(lock))}
                    </p>
                    <p className="truncate font-mono text-[11px] text-base-content/45" title={lock.address}>
                      {shortenId(lock.address, 14)}
                    </p>
                    <ExternalLink href={explorerTxUrl(lock.txHash)} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                      Locking transaction
                    </ExternalLink>
                    {busy === key && step ? <p className="mt-1 text-xs text-warning">{step}</p> : null}
                  </div>
                  {open ? (
                    <button className="btn btn-primary btn-sm shrink-0" disabled={busy != null} onClick={() => unlock(lock)}>
                      {busy === key ? <span className="loading loading-spinner loading-xs" /> : <LockOpenIcon className="size-4" />}
                      Take back
                    </button>
                  ) : (
                    <span className="flex shrink-0 items-center gap-1.5 text-xs text-base-content/55">
                      <LockClosedIcon className="size-4" />
                      locked
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export default function TimelockForm() {
  return <ConnectWallet message="Connect a wallet to lock ADA and tokens or to take back what you have locked.">{(wallet) => (
        <Suspense>
          <Timelocks wallet={wallet} />
        </Suspense>
      )}</ConnectWallet>;
}
