"use client";

import { useBrowserFormat } from "@components/useBrowserFormat";
import { answered } from "@cardano/answer";
import { explorerTxUrl } from "@cardano/network";
import { formatAda, formatLocalTime, shortenId } from "@cardano/format";
import { MAINNET_STAKE_ADDRESSES as STAKE_ADDRESS } from "@cardano/validation";
import { ConnectWalletButton, ExternalLink, Field, Notice, secondaryButtonClass, textareaClass, Clearable } from "@components/ui";
import { useHandle, useHandles } from "@components/useHandles";
import { useWallet } from "@components/useWallet";
import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";
import { useMemo, useState, useSyncExternalStore } from "react";
import { Currency, loadStatement, StatementRow } from "./loadStatement";
import { downloadCsv, formatFiat, useLoadOnce, usePrices } from "./pricedReport";
import { statementCsv, statementLines } from "./statement";

const STORAGE_KEY = "statementAddresses";
const VISIBLE_ROWS = 500;

const subscribeNothing = () => () => {};

/** A message as running text: wallets cut it into lines of 64 bytes, which is no place to break it. */
const oneLine = (message?: string | null) => message?.split(/\s*\n\s*/).join(" ");

const OPERATION_LABELS: Record<string, string> = {
  IN: "received",
  OUT: "sent",
  WITHDRAW: "reward withdrawal",
  REWARD_member: "staking reward",
  REWARD_leader: "pool operator reward",
  REWARD_refund: "deposit refund",
  REWARD_reserves: "reserves payout",
  REWARD_treasury: "treasury payout",
};

export default function WalletStatement() {
  useBrowserFormat();
  const { wallet, connect, connecting } = useWallet();
  // addresses of the last statement are remembered; null means the user has not typed yet
  const [typed, setInput] = useState<string | null>(null);
  const stored = useSyncExternalStore(subscribeNothing, () => localStorage.getItem(STORAGE_KEY) ?? "", () => "");
  // until something is typed the field holds the addresses of the last statement or the connected wallet
  const walletHandle = useHandle(wallet?.stakeAddress);
  // remembered stake addresses that own a handle are shown as that handle
  const storedHandles = useHandles(stored.match(STAKE_ADDRESS) ?? []);
  const input = typed ?? (stored.replace(STAKE_ADDRESS, (address) => (storedHandles[address] ? `$${storedHandles[address]}` : address)) || walletHandle || wallet?.stakeAddress || "");
  // without prices the statement itself is still useful
  const { currency, setCurrency, prices, priceError, ensurePrices } = usePrices();
  const [rows, setRows] = useState<StatementRow[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const addresses = useMemo(() => [...new Set((input.trim() || walletHandle || wallet?.stakeAddress || "").split(/[\s,;]+/).filter(Boolean))], [input, wallet, walletHandle]);

  const load = async () => {
    setLoading(true);
    try {
      const [statement] = await Promise.all([answered(loadStatement(addresses)), ensurePrices(currency)]);
      // only what could be loaded is remembered, a mistyped address would fail again on every visit
      localStorage.setItem(STORAGE_KEY, input.trim());
      setRows(statement);
      setShowAll(false);
    } finally {
      setLoading(false);
    }
  };

  // the addresses of the last statement or a connected wallet get their statement without a click;
  // whoever wants another address clears the field and types it
  useLoadOnce(Boolean(stored || wallet) && typed === null && !rows, load);

  const changeCurrency = (next: Currency) => {
    setCurrency(next);
    if (rows) ensurePrices(next);
  };

  const lines = useMemo(() => (rows ? statementLines(rows, prices[currency] ?? []) : []), [rows, prices, currency]);
  const visible = showAll ? lines : lines.slice(0, VISIBLE_ROWS);
  // the column takes room: only there when a transaction of the statement carries a message
  const hasMessages = lines.some((line) => line.message);
  const missingPrices = lines.some((line) => line.price == null);

  return (
    <div className="flex flex-col gap-6">
      <div className="surface flex flex-col gap-4 p-5">
        <Field label="Stake addresses, payment addresses or $handles, one per line" hint="Stake addresses include staking rewards. Several addresses are merged into one statement.">
          <Clearable
            value={input}
            onClear={() => {
              // forgets the remembered addresses too, so the next visit starts empty
              localStorage.removeItem(STORAGE_KEY);
              setInput("");
              setRows(null);
            }}
          >
            <textarea
              className={`${textareaClass} font-mono text-xs`}
              rows={3}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={walletHandle || wallet?.stakeAddress || "stake1…"}
            />
          </Clearable>
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          {addresses.length === 0 && !wallet ? (
            // nothing to load yet: the wallet is the quickest way to an address. Once connected it is loaded right away.
            <ConnectWalletButton
              busy={connecting}
              onClick={() => {
                setInput(null);
                connect();
              }}
            />
          ) : (
            <button className="btn btn-primary" onClick={load} disabled={addresses.length === 0 || loading}>
              {loading ? <span className="loading loading-spinner loading-xs" /> : null}
              Create statement
            </button>
          )}
          <select className="select w-24 border-line bg-base-300" value={currency} onChange={(e) => changeCurrency(e.target.value as Currency)} aria-label="Currency">
            <option>EUR</option>
            <option>USD</option>
          </select>
          {lines.length > 0 ? (
            <button className={`${secondaryButtonClass} ml-auto`} onClick={() => downloadCsv(`cardano-statement-${currency}.csv`, statementCsv(lines, currency))}>
              <ArrowDownTrayIcon className="size-4" />
              Export CSV
            </button>
          ) : null}
        </div>
      </div>

      {priceError ? <Notice tone="warning">No {currency} values: {priceError}</Notice> : null}
      {rows && !priceError && missingPrices ? <Notice>There are no prices before the end of September 2018, older rows have no {currency} value.</Notice> : null}

      {rows && lines.length === 0 ? <div className="surface px-6 py-16 text-center text-sm text-base-content/55">No transactions found.</div> : null}

      {lines.length > 0 ? (
        <div className="surface overflow-x-auto p-2">
          <table className="table table-sm">
            <thead>
              <tr className="text-xs text-base-content/55">
                <th>Time</th>
                <th className="text-right">Epoch</th>
                <th>Transaction</th>
                <th className="text-right">Change</th>
                <th className="text-right">{currency}</th>
                <th className="text-right">Balance</th>
                <th>Operations</th>
                {hasMessages ? <th>Message</th> : null}
              </tr>
            </thead>
            <tbody>
              {visible.map((line, index) => (
                <tr key={`${line.timestamp}-${line.txHash}-${index}`}>
                  <td className="whitespace-nowrap">{formatLocalTime(line.timestamp)}</td>
                  <td className="text-right tabular-nums">{line.epoch}</td>
                  <td className="whitespace-nowrap font-mono text-xs">
                    {line.txHash ? (
                      <ExternalLink href={explorerTxUrl(line.txHash)} className="inline-flex items-center gap-1 hover:text-primary">
                        {shortenId(line.txHash, 8)}
                      </ExternalLink>
                    ) : null}
                  </td>
                  <td className={`whitespace-nowrap text-right tabular-nums ${line.change < 0 ? "text-error" : "text-success"}`}>{formatAda(line.change)}</td>
                  <td className="whitespace-nowrap text-right tabular-nums text-base-content/65" title={line.price == null ? undefined : `1 ₳ = ${line.price} ${currency}`}>
                    {formatFiat(line.fiat, currency)}
                  </td>
                  <td className="whitespace-nowrap text-right tabular-nums">{formatAda(line.balance)}</td>
                  <td className="text-xs text-base-content/65">{line.operations.map((operation) => OPERATION_LABELS[operation] ?? operation).join(", ")}</td>
                  {hasMessages ? <td className="max-w-xs min-w-40 text-xs break-words">{oneLine(line.message)}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
          {lines.length > visible.length ? (
            <div className="p-3">
              <button className={secondaryButtonClass} onClick={() => setShowAll(true)}>
                Show all {lines.length} rows
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      <p className="text-xs text-base-content/45">
        Prices are Kraken closing prices: daily for the last two years, weekly before that. Staking rewards are listed at the start of the epoch they were earned in.
      </p>
    </div>
  );
}
