"use client";

import { adaToLovelace, formatAda, formatLocalTime, shortenId } from "@cardano/format";
import {
  claimAmount,
  claimGift,
  createGift,
  findMyGifts,
  Gift,
  GiftToken,
  giftKey,
  LoadedGift,
  loadGift,
  minGiftLovelace,
  newClaimSecret,
  reclaimGift,
  rememberedGiftSecret,
  rememberGiftSecret,
} from "@cardano/gift";
import { giftAmountError, giftFragment, parseGiftFragment } from "@cardano/giftScript";
import { explorerTxUrl, IS_MAINNET } from "@cardano/network";
import { POOL_TICKER } from "@cardano/pool";
import { SITE_URL } from "@cardano/site";
import { fundKeyAddress, hasKeyUtxo, KEY_FUNDING_LOVELACE, waitForKeyUtxo } from "@cardano/timelock";
import { assetKey, assetsInUtxos, lovelaceInUtxos, WalletAsset } from "@cardano/assets";
import { walletChangeAddress, walletUtxos } from "@cardano/transaction";
import { utf8Length } from "@cardano/hex";
import TokenSelect from "@components/TokenSelect";
import GiftTokens, { tokenFallbackName } from "./GiftTokens";
import ConnectWallet from "@components/ConnectWallet";
import CopyButton from "@components/CopyButton";
import { HandleNote, useAddressInput } from "@components/HandleAddress";
import TxResult from "@components/TxResult";
import { ExternalLink, Field, inputClass, Notice, PageHeader, secondaryButtonClass, textareaClass } from "@components/ui";
import { useHandle } from "@components/useHandles";
import { ConnectedWallet, useWallet } from "@components/useWallet";
import { Address } from "@emurgo/cardano-serialization-lib-browser";
import { watchConfirmation } from "@cardano/confirmation";
import { ArrowUturnLeftIcon, CheckCircleIcon, GiftIcon, PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

const NETWORK_ID = IS_MAINNET ? 1 : 0;

/** A message fits into the metadata of the transaction, in lines of 64 bytes. */
const MAX_MESSAGE_BYTES = 256;


/** The link on the site it was made on, so a link made in a local copy opens there as well. */
const giftUrl = (secret: Uint8Array, txHash: string) => `${typeof window === "undefined" ? SITE_URL : window.location.origin}/gift#${giftFragment({ secret, txHash })}`;

const WALLETS = [
  { name: "Lace", url: "https://www.lace.io" },
  { name: "Eternl", url: "https://eternl.io" },
  { name: "Vespr", url: "https://vespr.xyz" },
];

const tokenLabel = (token: GiftToken) => `${token.quantity} ${tokenFallbackName(token)}`;

function parseAddress(text: string) {
  try {
    const address = Address.from_bech32(text.trim());
    return address.network_id() === NETWORK_ID ? address : null;
  } catch {
    return null;
  }
}

/** Whether a transaction is on chain yet, followed like on the other pages. Calls `onConfirmed` once it is. */
function TxStatus({ txHash, waiting, confirmed, onConfirmed }: { txHash: string; waiting: string; confirmed: string; onConfirmed?: () => void }) {
  const [done, setDone] = useState(false);
  useEffect(
    () =>
      watchConfirmation(txHash, () => {
        setDone(true);
        onConfirmed?.();
      }),
    // the callback is new on every render, the transaction is what is followed
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [txHash]
  );
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm">
      {done ? (
        <span className="flex items-center gap-1 text-success">
          <CheckCircleIcon className="size-4" />
          {confirmed}
        </span>
      ) : (
        <span className="flex items-center gap-2 text-base-content/65">
          <span className="loading loading-spinner loading-xs" />
          {waiting}
        </span>
      )}
      <ExternalLink href={explorerTxUrl(txHash)} className="inline-flex items-center gap-1 text-primary hover:underline">
        Transaction
      </ExternalLink>
    </p>
  );
}

/** The gift as it looks to whoever opens the link: amount and message on a card. */
function GiftCard({ lovelace, tokens, message }: { lovelace: bigint; tokens: GiftToken[]; message: string }) {
  return (
    <div className="relative overflow-hidden rounded-box border border-line bg-base-200 p-6 sm:p-8">
      <div className="relative flex flex-col gap-4">
        <span className="icon-brand flex size-12 items-center justify-center rounded-field">
          <GiftIcon className="size-6" />
        </span>
        <p className="text-sm text-base-content/65">Someone sent you a gift on Cardano</p>
        <p className="text-brand text-4xl font-semibold tracking-tight tabular-nums">{formatAda(Number(lovelace))}</p>
        {tokens.length > 0 ? (
          <GiftTokens tokens={tokens} />
        ) : null}
        {message ? <p className="whitespace-pre-line text-base text-base-content/85">{message}</p> : null}
      </div>
    </div>
  );
}

function Claim({ secret, txHash }: { secret: Uint8Array; txHash: string }) {
  const [loaded, setLoaded] = useState<LoadedGift | null>(null);
  const [retry, setRetry] = useState(0);
  // null until something is typed: then the connected wallet's address stands in
  const [typed, setInput] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [claimed, setClaimed] = useState<{ txHash: string; address: string } | null>(null);
  const [received, setReceived] = useState<bigint | null>(null);
  const { wallet, connect, connecting } = useWallet();
  // the wallet's handle reads better than its address, and lies in the same wallet
  const walletHandle = useHandle(wallet?.stakeAddress);
  const claimedHandle = useHandle(claimed?.address);
  const input = typed ?? walletHandle ?? wallet?.changeAddress ?? "";
  const target = useAddressInput(input);
  const recipient = target.address ? parseAddress(target.address) : null;
  const addressError = target.error ?? (target.address && !recipient ? "Not a Cardano mainnet address" : undefined);

  useEffect(() => {
    let cancelled = false;
    loadGift(secret, txHash, NETWORK_ID).then(
      (result) => !cancelled && setLoaded(result),
      () => !cancelled && setLoaded({ state: "unknown" })
    );
    return () => {
      cancelled = true;
    };
  }, [secret, txHash, retry]);

  const gift = loaded?.state === "waiting" ? loaded.gift : null;
  useEffect(() => {
    if (!gift || !recipient) return;
    let cancelled = false;
    claimAmount(gift, recipient).then(
      (amount) => !cancelled && setReceived(amount),
      () => !cancelled && setReceived(null)
    );
    return () => {
      cancelled = true;
    };
    // the address object changes on every render, its text does not
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gift, target.address]);

  const claim = async () => {
    if (!gift || !recipient) return;
    setBusy(true);
    setError(null);
    try {
      setClaimed({ txHash: await claimGift(gift, secret, recipient), address: target.address });
    } catch (claimError) {
      setError((claimError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (claimed) {
    return (
      <div className="flex flex-col gap-6">
        <div className="surface flex flex-col gap-2 p-5">
          <p className="text-sm text-base-content/65">
            The gift is on its way to {claimedHandle ? (
              <span className="font-medium" title={claimed.address}>
                {claimedHandle}
              </span>
            ) : (
              <span className="break-all font-mono">{shortenId(claimed.address, 14)}</span>
            )}.
          </p>
          <TxStatus txHash={claimed.txHash} waiting="Waiting for the network, about a minute" confirmed="Arrived, your wallet shows it now" />
        </div>
        <div className="surface flex flex-col gap-3 p-5">
          <h2 className="font-semibold tracking-tight">Next: let your ADA earn rewards</h2>
          <p className="text-sm text-base-content/65">
            ADA in a wallet can be staked with a stake pool: it stays in your wallet, can be spent at any time and earns about 2 % a year. The staking check shows whether your wallet
            already does, and which pools are a good choice. This site is run by the small pool [{POOL_TICKER}], one of the pools it suggests.
          </p>
          <div>
            <Link href={`/check/${encodeURIComponent(claimed.address)}`} className="btn btn-primary btn-sm">
              Check my staking
            </Link>
          </div>
        </div>
        <div className="surface flex flex-col gap-3 p-5">
          <h2 className="font-semibold tracking-tight">Send a gift yourself</h2>
          <p className="text-sm text-base-content/65">Put ADA into a link like this one and send it to someone. If nobody claims it, it goes back to you.</p>
          <div>
            <a href="/gift" className={secondaryButtonClass}>
              <GiftIcon className="size-4" />
              Make a gift link
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div className="flex justify-center py-16">
        <span className="loading loading-spinner loading-md text-primary" />
      </div>
    );
  }

  if (loaded.state === "unknown") {
    return (
      <Notice tone="warning">
        This gift cannot be found on chain. A gift that was made a moment ago needs a minute until the network has it.{" "}
        <button className="link" onClick={() => setRetry(retry + 1)}>
          Try again
        </button>
        . If it stays like this, the link is not complete: ask whoever sent it for the whole link.
      </Notice>
    );
  }

  if (loaded.state === "gone") {
    return (
      <div className="flex flex-col gap-6">
        {loaded.lovelace != null ? <GiftCard lovelace={loaded.lovelace} tokens={loaded.tokens} message={loaded.message} /> : null}
        <Notice>
          {loaded.goneAt
            ? `This gift is gone since ${formatLocalTime(loaded.goneAt)}: it has been claimed, or the sender took it back.`
            : "This gift has been claimed already, or the sender took it back."}
        </Notice>
        <a href="/gift" className={`${secondaryButtonClass} w-fit`}>
          <GiftIcon className="size-4" />
          Make a gift link yourself
        </a>
      </div>
    );
  }

  const fee = received != null ? loaded.gift.lovelace - received : null;
  return (
    <div className="flex flex-col gap-6">
      <GiftCard lovelace={loaded.gift.lovelace} tokens={loaded.gift.tokens} message={loaded.gift.message} />

      <div className="surface flex flex-col gap-4 p-5">
        <p className="section-label">Claim to your wallet</p>
        <Field label="Your Cardano address or $handle" error={addressError}>
          <input className={inputClass} value={input} onChange={(e) => setInput(e.target.value)} placeholder="addr1… or $handle" autoComplete="off" spellCheck={false} />
        </Field>
        <HandleNote input={target} />
        {wallet && typed == null ? <span className="text-[11px] text-base-content/55">{walletHandle ? `The handle` : "The receive address"} of your connected wallet ({wallet.info.name}). Type another one to claim elsewhere.</span> : null}
        {!wallet ? (
          <button type="button" className={`${secondaryButtonClass} w-fit`} onClick={connect} disabled={connecting}>
            Use the address of my browser wallet
          </button>
        ) : null}
        {received != null && fee != null ? (
          <p className="text-sm text-base-content/65">
            You receive {formatAda(Number(received))}, the network fee of {formatAda(Number(fee))} is paid from the gift. Your wallet is not asked to sign anything.
          </p>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div>
          <button className="btn btn-primary" disabled={!recipient || busy || target.resolving} onClick={claim}>
            {busy ? <span className="loading loading-spinner loading-sm" /> : <GiftIcon className="size-4" />}
            Claim
          </button>
        </div>
      </div>

      <div className="surface flex flex-col gap-2 p-5 text-sm text-base-content/65">
        <h2 className="font-semibold tracking-tight text-base-content">No Cardano wallet yet?</h2>
        <p>
          Install one, it takes two minutes and is free:{" "}
          {WALLETS.map((entry, index) => (
            <span key={entry.name}>
              {index > 0 ? ", " : ""}
              <ExternalLink href={entry.url} className="inline-flex items-center gap-1 text-primary hover:underline">
                {entry.name}
              </ExternalLink>
            </span>
          ))}
          . Write the recovery phrase down on paper, then come back to this link and paste the wallet&apos;s receive address above.
        </p>
        <p>
          Claiming never asks for your recovery phrase or a signature. A page that does is not this one. Until you claim it, the sender can still take the gift back.
        </p>
      </div>
    </div>
  );
}

function MyGifts({ wallet, reload }: { wallet: ConnectedWallet; reload: number }) {
  const [loaded, setLoaded] = useState<{ wallet: ConnectedWallet; gifts: Gift[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [result, setResult] = useState<{ title: string; txHash: string } | null>(null);
  const [again, setAgain] = useState(0);

  useEffect(() => {
    let cancelled = false;
    findMyGifts(wallet.stakeAddress, wallet.keyHashes).then((gifts) => !cancelled && setLoaded({ wallet, gifts }));
    return () => {
      cancelled = true;
    };
  }, [wallet, reload, again]);

  const gifts = loaded?.wallet === wallet ? loaded.gifts : null;

  /**
   * With the link still in this browser its key claims the gift to the wallet, no signature needed. Without it the
   * wallet signs as the sender, which works in any browser.
   */
  const takeBack = async (gift: Gift) => {
    const secret = rememberedGiftSecret(gift.txHash);
    if (!confirm(`Take this gift back?\n\nIt comes back to your wallet now and the link stops working.${secret ? " The network fee is paid from the gift, your wallet signs nothing." : ""}`)) return;
    setBusy(giftKey(gift));
    try {
      if (secret) {
        setResult({ title: "Gift taken back", txHash: await claimGift(gift, secret, Address.from_bech32(wallet.changeAddress)) });
        return;
      }
      // a wallet with many addresses signs only with the keys of its inputs, see the timelock
      if (!(await hasKeyUtxo(wallet.connection, gift.terms.senderKeyHash))) {
        const funding = formatAda(Number(KEY_FUNDING_LOVELACE));
        if (!confirm(`Your wallet holds no ADA at the address this gift was made from, and would not sign for it.\n\nFirst ${funding} move to that address of your own wallet, then the gift comes back. Each step asks for a signature.`)) return;
        setStep(`Step 1 of 2: sign the transfer of ${funding} to your own address`);
        await fundKeyAddress(wallet.connection, gift.terms.senderKeyHash);
        setStep("Step 1 of 2 is sent. Waiting until your wallet shows it");
        await waitForKeyUtxo(wallet.connection, gift.terms.senderKeyHash);
        setStep("Step 2 of 2: sign the take back");
      }
      setResult({ title: "Gift taken back", txHash: await reclaimGift(wallet.connection, gift) });
    } finally {
      setBusy(null);
      setStep(null);
    }
  };

  if (result) {
    return (
      <TxResult title={result.title} txHashes={[result.txHash]} onReset={() => { setResult(null); setAgain(again + 1); }} resetLabel="Back to my gifts">
        <p className="text-sm text-base-content/65">The list follows the chain, it shows the change a moment after the confirmation.</p>
      </TxResult>
    );
  }

  return (
    <div className="surface flex flex-col gap-4 p-5">
      <p className="section-label">My open gifts</p>
      {!gifts ? (
        <div className="flex justify-center py-6">
          <span className="loading loading-spinner loading-md text-primary" />
        </div>
      ) : gifts.length === 0 ? (
        <p className="text-sm text-base-content/55">No gift of this wallet is waiting to be claimed.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {gifts.map((gift) => {
            const key = giftKey(gift);
            const secret = rememberedGiftSecret(gift.txHash);
            return (
              <li key={key} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                <div className="min-w-0">
                  <p className="text-brand text-sm font-semibold tabular-nums">
                    {formatAda(Number(gift.lovelace))}
                    {gift.tokens.length > 0 ? <span className="font-normal text-base-content/65"> + {gift.tokens.map(tokenLabel).join(", ")}</span> : null}
                  </p>
                  {gift.message ? <p className="truncate text-xs text-base-content/65">{gift.message}</p> : null}
                  {busy === key && step ? <p className="mt-1 text-xs text-warning">{step}</p> : null}
                </div>
                <div className="flex shrink-0 gap-2">
                  {secret ? <CopyButton text={giftUrl(secret, gift.txHash)}>Copy link</CopyButton> : null}
                  <button className={secondaryButtonClass} disabled={busy != null} onClick={() => takeBack(gift)}>
                    {busy === key ? <span className="loading loading-spinner loading-xs" /> : <ArrowUturnLeftIcon className="size-4" />}
                    Take back
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-base-content/45">Links can be copied again in the browser they were made in. The gifts themselves are found on chain, with this wallet in any browser.</p>
    </div>
  );
}

interface TokenRow {
  key: string;
  amount: string;
}

function Create({ wallet }: { wallet: ConnectedWallet }) {
  const [ada, setAda] = useState("");
  const [tokenRows, setTokenRows] = useState<TokenRow[]>([]);
  const [message, setMessage] = useState("");
  const [available, setAvailable] = useState<{ wallet: ConnectedWallet; lovelace: bigint; assets: WalletAsset[]; changeAddress: Address } | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ url: string; txHash: string; label: string } | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([walletUtxos(wallet.connection), walletChangeAddress(wallet.connection)]).then(
      ([utxos, changeAddress]) => !cancelled && setAvailable({ wallet, lovelace: lovelaceInUtxos(utxos), assets: assetsInUtxos(utxos), changeAddress })
    );
    return () => {
      cancelled = true;
    };
  }, [wallet, reload]);

  const walletFunds = available?.wallet === wallet ? available : null;
  const walletTokens = useMemo(() => walletFunds?.assets ?? [], [walletFunds]);
  const walletAssets = useMemo(() => new Map(walletTokens.map((asset) => [assetKey(asset.policyId, asset.name), asset])), [walletTokens]);

  const tokenErrors = tokenRows.map((row) => {
    const asset = walletAssets.get(row.key);
    if (!asset) return "Select a token";
    if (!/^\d+$/.test(row.amount) || BigInt(row.amount) <= 0n) return "Whole number ≥ 1";
    if (tokenRows.filter((other) => other.key === row.key).length > 1) return "Listed twice";
    return BigInt(row.amount) > asset.quantity ? `Only ${asset.quantity} in wallet` : undefined;
  });
  const tokensValid = tokenErrors.every((error) => !error);
  const tokens = useMemo(
    (): GiftToken[] =>
      tokenRows.flatMap((row) => {
        const asset = walletAssets.get(row.key);
        return asset && /^\d+$/.test(row.amount) && BigInt(row.amount) > 0n ? [{ policyId: asset.policyId, name: asset.name, quantity: BigInt(row.amount) }] : [];
      }),
    [tokenRows, walletAssets]
  );

  // tokens need ADA along: what is typed is raised to the least the gift can hold
  const minLovelace = useMemo(() => (walletFunds && tokensValid ? minGiftLovelace(walletFunds.changeAddress, tokens) : undefined), [walletFunds, tokensValid, tokens]);
  const typedLovelace = adaToLovelace(ada);
  const raised = minLovelace != null && tokens.length > 0 && typedLovelace < minLovelace;
  const lovelace = raised ? minLovelace : typedLovelace;
  const somethingToGive = ada !== "" || tokens.length > 0;
  const amountError = somethingToGive && !raised ? giftAmountError(lovelace, walletFunds?.lovelace) : walletFunds && lovelace > walletFunds.lovelace ? "More than in wallet" : undefined;
  const messageError = utf8Length(message) > MAX_MESSAGE_BYTES ? `At most ${MAX_MESSAGE_BYTES} bytes` : undefined;
  const canCreate = somethingToGive && tokensValid && minLovelace != null && !amountError && !messageError && !busy;
  const what = [formatAda(Number(lovelace)), ...tokens.map(tokenLabel)].join(", ");

  const create = async () => {
    if (!confirm(`Put ${what} into a gift link?\n\nWhoever has the link can claim it. Until then you can take it back at any time, under "My open gifts".`)) return;
    setBusy(true);
    try {
      const secret = newClaimSecret();
      const txHash = await createGift(wallet.connection, wallet.keyHash, secret, lovelace, tokens, message);
      rememberGiftSecret(txHash, secret);
      setMade({ url: giftUrl(secret, txHash), txHash, label: what });
      setAda("");
      setTokenRows([]);
      setMessage("");
      setReload(reload + 1);
    } finally {
      setBusy(false);
    }
  };

  const shareText = made ? `A gift for you on Cardano: ${made.url}` : "";

  return (
    <div className="flex flex-col gap-6">
      {made ? (
        <div className="alert-card flex flex-col gap-4 rounded-box p-5">
          <h2 className="font-semibold tracking-tight">Your gift link for {made.label}</h2>
          <p className="break-all rounded-field border border-line bg-base-300 px-3 py-2 font-mono text-xs">{made.url}</p>
          <div className="flex flex-wrap gap-2">
            <CopyButton text={made.url}>Copy link</CopyButton>
            <ExternalLink href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}>WhatsApp</ExternalLink>
            <ExternalLink href={`https://t.me/share/url?url=${encodeURIComponent(made.url)}&text=${encodeURIComponent("A gift for you on Cardano")}`}>Telegram</ExternalLink>
            <ExternalLink href={`mailto:?subject=${encodeURIComponent("A gift for you on Cardano")}&body=${encodeURIComponent(shareText)}`}>Mail</ExternalLink>
          </div>
          <TxStatus
            txHash={made.txHash}
            waiting="Waiting for confirmation: the link works once the gift is on chain, in about a minute"
            confirmed="Confirmed, the link works now"
            onConfirmed={() => setReload((count) => count + 1)}
          />
          <p className="text-sm text-base-content/65">Whoever has this link can claim the ADA, like cash in an envelope: send it only to the person it is meant for.</p>
        </div>
      ) : null}

      <div className="surface flex flex-col gap-4 p-5">
        <p className="section-label">New gift</p>
        <div className="grid gap-4 sm:max-w-sm">
          <Field
            label="₳ to give"
            error={amountError}
            hint={
              raised && minLovelace != null
                ? `Raised to ${formatAda(Number(minLovelace))}: tokens need ADA along, and the claim pays its fee from it`
                : walletFunds
                  ? `${formatAda(Number(walletFunds.lovelace))} in wallet, the transaction fee comes on top`
                  : undefined
            }
          >
            <input className={inputClass} type="number" min="2" step="1" value={ada} onChange={(e) => setAda(e.target.value)} placeholder="10" />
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
        <button type="button" className={`${secondaryButtonClass} w-fit`} onClick={() => setTokenRows([...tokenRows, { key: "", amount: "1" }])} disabled={walletAssets.size === 0}>
          <PlusIcon className="size-4" />
          Add token or NFT
        </button>
        <Field label="Message (optional, public on chain)" error={messageError}>
          <textarea className={textareaClass} rows={3} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Merry Christmas!" />
        </Field>
        <div>
          <button className="btn btn-primary" disabled={!canCreate} onClick={create}>
            {busy ? <span className="loading loading-spinner loading-sm" /> : <GiftIcon className="size-4" />}
            Create gift link
          </button>
        </div>
      </div>

      <MyGifts wallet={wallet} reload={reload} />
    </div>
  );
}

export default function GiftApp() {
  const [fragment, setFragment] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setFragment(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const link = useMemo(() => (fragment ? parseGiftFragment(fragment) : null), [fragment]);

  if (fragment == null) return null;

  if (link) {
    return (
      <>
        <PageHeader title="You got a gift" art="gift" compact>
          ADA sent to you as a link. Claim it to any Cardano wallet, no signature needed.
        </PageHeader>
        <Claim secret={link.secret} txHash={link.txHash} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Gift link" art="gift">
        Put ADA, tokens or NFTs into a link and send it by chat, mail or on a card. Whoever opens it claims the gift to any wallet. Until then you can take it back.
      </PageHeader>
      <div className="flex flex-col gap-6">
        {fragment && fragment !== "#" ? <Notice tone="warning">This gift link is not complete. Ask whoever sent it for the whole link, everything after the # belongs to it.</Notice> : null}
        <Notice>
          The gift waits at an address of a native script, without any smart contract custody: the key in the link can claim it, your wallet can take it back, both at any time.
          Nobody else can move it, this site neither. Until it is claimed it keeps counting for your stake delegation.
        </Notice>
        <ConnectWallet message="Connect a wallet to make a gift link or to take back gifts nobody claimed.">{(wallet) => <Create wallet={wallet} />}</ConnectWallet>
      </div>
    </>
  );
}
