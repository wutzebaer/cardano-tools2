"use client";

import { useBrowserFormat } from "@components/useBrowserFormat";
import { answered } from "@cardano/answer";
import { formatLovelace, formatMoney, formatTokenAmount, LOVELACE_PER_ADA, shortenId } from "@cardano/format";
import { registrySubject } from "@cardano/tokenRegistry";
import { Verified } from "@components/JpgStoreIcons";
import ConnectWallet from "@components/ConnectWallet";
import TokenCard from "@components/TokenCard";
import { ConnectWalletButton, Field, Notice, textareaClass, Clearable } from "@components/ui";
import { useHandle, useHandles } from "@components/useHandles";
import { useWallet } from "@components/useWallet";
import { PaperAirplaneIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AddressTokens, loadAddressTokens } from "./loadTokens";
import SendFunds from "./SendFunds";

/** The addresses of the last search, so a wallet of several addresses is typed once. */
const ADDRESSES_KEY = "myAddresses";
const subscribeNothing = () => () => {};

type Currency = "EUR" | "USD";
const CURRENCY_KEY = "currency";
/** The currency values are shown in: kept in the browser, so it is chosen once. */
const currencyListeners = new Set<() => void>();
const onCurrency = (listener: () => void) => {
  currencyListeners.add(listener);
  return () => {
    currencyListeners.delete(listener);
  };
};
const storedCurrency = (): Currency => (localStorage.getItem(CURRENCY_KEY) === "USD" ? "USD" : "EUR");
const chooseCurrency = (currency: Currency) => {
  localStorage.setItem(CURRENCY_KEY, currency);
  currencyListeners.forEach((listener) => listener());
};

export default function MyTokens() {
  useBrowserFormat();
  const { wallet, connect, connecting } = useWallet();
  const router = useRouter();
  const pathname = usePathname();
  // the searched address lives in the URL, so coming back from a token shows the same list again
  const query = useSearchParams().get("address") ?? "";
  // null until something is typed: the field then holds the searched address or the connected wallet
  const [typed, setInput] = useState<string | null>(null);
  const walletHandle = useHandle(wallet?.stakeAddress);
  const stored = useSyncExternalStore(subscribeNothing, () => localStorage.getItem(ADDRESSES_KEY) ?? "", () => "");
  // one address per line in the field, however they were given, and as the handle where its wallet owns one
  const searched = (query || stored).split(/[\s,;]+/).filter(Boolean);
  const searchedHandles = useHandles(searched);
  const input = typed ?? (searched.map((address) => (searchedHandles[address] ? `$${searchedHandles[address]}` : address)).join("\n") || walletHandle || wallet?.stakeAddress || "");
  const [result, setResult] = useState<{ query: string; data?: AddressTokens; error?: string } | null>(null);
  const [sending, setSending] = useState(false);
  const currency = useSyncExternalStore(onCurrency, storedCurrency, (): Currency => "EUR");

  // without an explicit search the addresses of the last one are shown, or the connected wallet
  const address = query || stored || wallet?.stakeAddress || "";

  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    answered(loadAddressTokens(address, true))
      .then((data) => ({ query: address, data }))
      .catch((error) => ({ query: address, error: error instanceof Error ? error.message : String(error) }))
      .then((loaded) => {
        if (!cancelled) setResult(loaded);
      });
    return () => {
      cancelled = true;
    };
  }, [address]);

  const current = result?.query === address ? result : null;
  const loading = Boolean(address) && !current;

  const groups = useMemo(() => {
    const byPolicy = new Map<string, AddressTokens["tokens"]>();
    for (const token of current?.data?.tokens ?? []) {
      byPolicy.set(token.maPolicyId, [...(byPolicy.get(token.maPolicyId) ?? []), token]);
    }
    return [...byPolicy];
  }, [current]);

  // what the wallet is worth: its ADA, the tokens with a price and the NFTs at what their collection sold for
  const worth = useMemo(() => {
    const found = current?.data?.worth;
    if (!found) return null;
    const tokens = current?.data?.tokens ?? [];
    const sum = (kind: "price" | "sales") => tokens.reduce((total, token) => total + (found.values[token.maFingerprint]?.kind === kind ? found.values[token.maFingerprint].ada : 0), 0);
    const ada = (found.lovelace ?? 0) / LOVELACE_PER_ADA;
    const priced = sum("price");
    const nfts = sum("sales");
    const unvalued = tokens.filter((token) => !found.values[token.maFingerprint]).length;
    return { ...found, ada, priced, nfts, total: ada + priced + nfts, unvalued };
  }, [current]);
  const ada = (value: number) => formatLovelace(value * LOVELACE_PER_ADA, { maxDigits: value < 100 ? 2 : 0 });
  const worthParts = worth
    ? [
        { label: "ADA", value: worth.lovelace == null ? null : worth.ada, color: "bg-primary" },
        { label: "Tokens", value: worth.priced, color: "bg-white" },
        { label: "NFTs", value: worth.nfts, color: "bg-[#0e7490]" },
      ]
    : [];
  // values in the chosen currency; in ADA while its price is not known
  const rate = currency === "USD" ? worth?.adaPrice.usd : worth?.adaPrice.eur;
  const money = (value: number) => (rate ? formatMoney(value * rate, currency) : ada(value));

  const search = (e: FormEvent) => {
    e.preventDefault();
    const address = input.trim().split(/[\s,;]+/).filter(Boolean).join(" ");
    // an emptied field forgets the addresses and shows the connected wallet again
    if (address) localStorage.setItem(ADDRESSES_KEY, address);
    else localStorage.removeItem(ADDRESSES_KEY);
    setInput(null);
    router.replace(address ? `${pathname}?address=${encodeURIComponent(address)}` : pathname, { scroll: false });
  };

  return (
    <div className="flex flex-col gap-5 sm:gap-8">
      <form onSubmit={search} className="surface flex flex-col gap-4 p-5">
        <Field label="Stake addresses, payment addresses or $handles, one per line" hint="An address with a stake key stands for its whole wallet. Several addresses are added up. Or connect a wallet to see what it holds.">
          <Clearable
            value={input}
            onClear={() => {
              // forgets the remembered addresses too and leaves the searched one
              localStorage.removeItem(ADDRESSES_KEY);
              setInput("");
              if (query) router.replace(pathname, { scroll: false });
            }}
          >
            <textarea className={`${textareaClass} font-mono text-xs`} rows={3} value={input} onChange={(e) => setInput(e.target.value)} placeholder={walletHandle || wallet?.stakeAddress || "stake1…"} />
          </Clearable>
        </Field>
        <div className="flex flex-wrap items-center gap-2">
          {input.trim() === "" && !wallet ? (
            // nothing to show yet: the wallet is the quickest way to an address. Once connected it is shown right away.
            <ConnectWalletButton
              busy={connecting}
              onClick={() => {
                setInput(null);
                connect();
              }}
            />
          ) : (
            <button className="btn btn-primary" type="submit" disabled={loading}>
              {loading ? <span className="loading loading-spinner loading-xs" /> : null}
              Show wallet
            </button>
          )}
          <select className="select w-24 border-line bg-base-300" value={currency} onChange={(e) => chooseCurrency(e.target.value as Currency)} aria-label="Currency">
            <option>EUR</option>
            <option>USD</option>
          </select>
        </div>
      </form>

      {/* on its own, not next to the address field: a "Send" there reads as if it sent off what is typed */}
      <section className="surface">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-5">
          <span className="icon-brand flex size-11 shrink-0 items-center justify-center rounded-field">
            <PaperAirplaneIcon className="size-5" />
          </span>
          <div className="min-w-0 flex-1 basis-52">
            <h2 className="font-semibold tracking-tight">Send ADA or tokens</h2>
            <p className="mt-0.5 text-sm text-base-content/65">From your own wallet to an address, a stake address or a $handle.</p>
          </div>
          <button type="button" className="btn gap-2 border-line bg-base-300 hover:border-line-strong" aria-expanded={sending} onClick={() => setSending(!sending)}>
            {sending ? null : <PaperAirplaneIcon className="size-4" />}
            {sending ? "Close" : "Send"}
          </button>
        </div>
        {/* the form opens inside this box, below a line: the cards it is made of lose their own frame here */}
        {sending ? (
          <div className="border-t border-line [&>.surface]:rounded-none [&>.surface]:border-0 [&>.surface]:bg-transparent">
            <ConnectWallet message="Connect the wallet to send ADA or tokens from.">{(connected) => <SendFunds key={connected.stakeAddress} wallet={connected} />}</ConnectWallet>
          </div>
        ) : null}
      </section>

      {current?.error ? <Notice tone="error">{current.error}</Notice> : null}
      {current?.data && groups.length === 0 ? <div className="surface px-6 py-16 text-center text-sm text-base-content/55">No tokens found.</div> : null}

      {worth && (worth.total > 0 || worth.lovelace != null) ? (
        <section className="surface flex flex-col gap-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <h2 className="text-sm font-medium text-base-content/60">Estimated value</h2>
            <p className="flex flex-col items-end">
              <span className="text-brand text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{money(worth.total)}</span>
              {rate ? <span className="text-xs text-base-content/55 tabular-nums">{ada(worth.total)}</span> : null}
            </p>
          </div>
          {/* what the wallet is made of: one bar, each part as wide as its share */}
          {worth.total > 0 ? (
            <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
              {worthParts.map((part) => (part.value ? <div key={part.label} className={`${part.color} min-w-1`} style={{ flexGrow: part.value }} /> : null))}
            </div>
          ) : null}
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {worthParts.map((part) => (
              <div key={part.label} className="rounded-field border border-line bg-base-300/40 p-3">
                <dt className="flex items-center gap-2 text-xs text-base-content/55">
                  <span className={`size-2 rounded-full ${part.color}`} />
                  {part.label}
                  {part.value != null && worth.total > 0 ? <span className="ml-auto tabular-nums text-base-content/45">{Math.round((part.value / worth.total) * 100)} %</span> : null}
                </dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{part.value == null ? "unknown" : money(part.value)}</dd>
                {/* the same in ADA, small below it */}
                {part.value != null && rate ? <dd className="text-xs text-base-content/55 tabular-nums">{ada(part.value)}</dd> : null}
              </div>
            ))}
          </dl>
          <p className="text-xs text-base-content/45">
            Tokens at their price on Minswap, NFTs at the average of the last 10 sales of their collection on Wayup: a single NFT can be worth more or less.
            {worth.lovelace == null ? "" : " ADA include the rewards."}
            {worth.lovelaceIncomplete ? " The ADA of an address without a stake key are not counted." : ""}
            {worth.unvalued > 0 ? ` ${worth.unvalued} ${worth.unvalued === 1 ? "token has no price and counts" : "tokens have no price and count"} as nothing.` : ""}
          </p>
        </section>
      ) : null}

      {groups.map(([policyId, tokens]) => {
        const collection = current?.data?.collections[policyId];
        return (
          <section key={policyId} className="flex flex-col gap-3">
            <Link href={`/browse/search/${policyId}`} className="flex w-fit items-center gap-1.5 text-sm font-medium hover:text-primary" title={policyId}>
              <span className={collection?.name ? "" : "font-mono"}>{collection?.name ?? shortenId(policyId, 8)}</span>
              {collection?.verified ? <Verified className="size-4" /> : null}
              <span className="text-xs font-normal text-base-content/45">{tokens.length}</span>
            </Link>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-5">
              {tokens.map((token) => {
                // a registered token is held in its own unit: 37,362.44 NIGHT and not 37 billion tokens
                const registered = current?.data?.registry[registrySubject(token)];
                const amount = token.quantity === 1 && !registered?.decimals ? "1 token" : `${formatTokenAmount(token.quantity, registered?.decimals ?? 0)} ${registered?.ticker ?? "tokens"}`;
                const value = worth?.values[token.maFingerprint];
                const footer = value ? (
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate">{amount}</span>
                    <span className="shrink-0 text-base-content/70" title={value.kind === "sales" ? "The average of the last 10 sales of the collection on Wayup" : "At the price on Minswap"}>
                      {value.kind === "sales" ? "≈ " : ""}
                      {money(value.ada)}
                    </span>
                  </span>
                ) : (
                  amount
                );
                return <TokenCard key={token.maFingerprint} item={token} collection={collection} registry={registered} footer={footer} />;
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
