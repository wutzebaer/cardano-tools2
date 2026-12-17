"use client";

import { DEXHUNTER_CATEGORIES, DEXHUNTER_DISCORD, DEXHUNTER_FEE_ADA, DEXHUNTER_FEE_HANDLE, DEXHUNTER_FORM } from "@cardano/dexhunter";
import { payDexHunterFee } from "@cardano/dexHunterFee";
import { explorerTxUrl } from "@cardano/network";
import CopyButton from "@components/CopyButton";
import { ExternalLink, inputClass, Notice, secondaryButtonClass, StepNumber } from "@components/ui";
import { useWallet } from "@components/useWallet";
import { CheckCircleIcon, WalletIcon } from "@heroicons/react/24/outline";
import { ReactNode, useEffect, useState } from "react";

type Saved = { ticker: string; x: string; category: string; feeTxHash: string };

const storageKey = (id: string) => `dexhunter:${id}`;

/**
 * The way onto DexHunter's list of verified tokens: the fee paid from the wallet to DexHunter's $handle, then its form,
 * with every answer ready to copy. What the creator types and the fee transaction are kept in this browser.
 */
export default function DexHunterSteps({ id, policyId, feeAddress, logo, found }: { id: string; policyId: string; feeAddress: string | null; logo?: string; found: { ticker: string; x: string } }) {
  const { wallet, connect, connecting } = useWallet();
  const [saved, setSaved] = useState<Saved>({ ticker: found.ticker, x: found.x, category: "", feeTxHash: "" });
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string>();

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey(id)) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser's storage is only there after the first render
      if (stored && typeof stored === "object") setSaved((current) => ({ ...current, ...stored }));
    } catch {
      // nothing kept, or nothing readable: the answers found stay
    }
  }, [id]);

  const update = (change: Partial<Saved>) =>
    setSaved((current) => {
      const next = { ...current, ...change };
      localStorage.setItem(storageKey(id), JSON.stringify(next));
      return next;
    });

  const ticker = saved.ticker.trim();
  const feeTxHash = saved.feeTxHash.trim();
  const feePaid = /^[0-9a-f]{64}$/.test(feeTxHash);

  const pay = async () => {
    if (!wallet || !feeAddress) return;
    setPayError(undefined);
    setPaying(true);
    try {
      update({ feeTxHash: await payDexHunterFee(wallet.connection, feeAddress, ticker, policyId) });
    } catch (error) {
      setPayError(error instanceof Error ? error.message : "The payment failed.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Step number={1} title="Describe the token">
        <div className="grid w-full gap-3 sm:grid-cols-2">
          <Input label="Ticker" value={saved.ticker} onChange={(value) => update({ ticker: value })} placeholder="TICKER" />
          <Input label="X username of the project" value={saved.x} onChange={(value) => update({ x: value.replace(/^@/, "") })} placeholder="username" />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-base-content/55">Category, as the form offers them</span>
          <div className="flex flex-wrap gap-2">
            {DEXHUNTER_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                className={`btn btn-sm ${saved.category === category ? "btn-primary" : "border-line bg-base-300"}`}
                aria-pressed={saved.category === category}
                onClick={() => update({ category })}
              >
                {category}
              </button>
            ))}
          </div>
        </div>
      </Step>

      <Step number={2} title={`Pay the fee of ${DEXHUNTER_FEE_ADA} ADA`}>
        <p>
          DexHunter&apos;s form asks for {DEXHUNTER_FEE_ADA} ADA to <b className="text-white">${DEXHUNTER_FEE_HANDLE}</b> and the hash of that payment. The button pays to the address the handle points to right now, your wallet shows it before you sign.
        </p>
        {feePaid ? (
          <p className="flex flex-wrap items-center gap-2 text-success">
            <CheckCircleIcon className="size-5" />
            Paid.
            <ExternalLink className="link text-sm" href={explorerTxUrl(feeTxHash)}>
              See the transaction
            </ExternalLink>
          </p>
        ) : !feeAddress ? (
          <Notice tone="error">The handle ${DEXHUNTER_FEE_HANDLE} could not be looked up just now. Reload the page in a minute.</Notice>
        ) : wallet ? (
          <button type="button" className="btn btn-primary btn-sm" disabled={!ticker || paying} onClick={pay}>
            {paying ? <span className="loading loading-spinner loading-xs" /> : null}
            Pay {DEXHUNTER_FEE_ADA} ADA to ${DEXHUNTER_FEE_HANDLE}
          </button>
        ) : (
          <button type="button" className={secondaryButtonClass} onClick={connect} disabled={connecting}>
            <WalletIcon className="size-4" />
            Connect wallet to pay
          </button>
        )}
        {!ticker && !feePaid ? <span className="text-[11px] text-warning">Type the ticker in step 1 first, it goes into the payment&apos;s message.</span> : null}
        {payError ? <Notice tone="error">{payError}</Notice> : null}
        {feeAddress && !feePaid ? (
          <p className="break-all text-[12px] text-base-content/50">
            ${DEXHUNTER_FEE_HANDLE} points to {feeAddress.slice(0, 12)}…{feeAddress.slice(-6)}. Paid already? Paste the transaction hash here:
          </p>
        ) : null}
        <input className={`${inputClass} font-mono text-xs`} value={saved.feeTxHash} onChange={(e) => update({ feeTxHash: e.target.value.trim().toLowerCase() })} placeholder="Transaction hash of the fee" spellCheck={false} />
      </Step>

      {feePaid && ticker && saved.x.trim() && saved.category ? (
        <Step number={3} title="Fill in DexHunter's form">
          <p>
            <ExternalLink href={DEXHUNTER_FORM}>Open the form</ExternalLink> and copy each answer into its field. Its team posted it in the channel #open-ticket of its{" "}
            <ExternalLink href={DEXHUNTER_DISCORD}>Discord</ExternalLink>.
          </p>
          <CopyRow label="Token Policy" value={policyId} />
          <CopyRow label="Token Ticker" value={ticker} />
          <CopyRow label={`Tx Hash (${DEXHUNTER_FEE_ADA} ADA to $${DEXHUNTER_FEE_HANDLE})`} value={feeTxHash} />
          <CopyRow label="X Username" value={saved.x.trim()} />
          <div className="flex w-full flex-col gap-2 rounded-field border border-line bg-base-300 p-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-base-content/55">Token Image</p>
              <p className="text-sm text-white">{logo ? "The token's logo, at most 1 MB" : "Your own picture of the token, at most 1 MB"}</p>
            </div>
            {logo ? (
              <a className={secondaryButtonClass} href={logo} download target="_blank" rel="noopener noreferrer">
                Download
              </a>
            ) : null}
          </div>
          <CopyRow label="Category: pick it in the list" value={saved.category} />
          <p>Then click Submit.</p>
        </Step>
      ) : (
        <Step number={3} title="Fill in DexHunter's form">
          <p>{feePaid ? "Fill in ticker, X username and category in step 1 first." : "Comes after the fee: the form asks for its transaction hash."}</p>
        </Step>
      )}

      <Step number={4} title="Wait for DexHunter">
        <p>DexHunter&apos;s team checks the request. Come back to this page: once it lists the token as verified, the DexHunter line above turns green.</p>
      </Step>
    </div>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <StepNumber>{number}</StepNumber>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2 text-sm text-base-content/70">
        <h3 className="text-base font-semibold text-white">{title}</h3>
        {children}
      </div>
    </div>
  );
}

function Input({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-base-content/55">{label}</span>
      <input className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </label>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex w-full flex-col gap-2 rounded-field border border-line bg-base-300 p-3 sm:flex-row sm:items-start">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-base-content/55">{label}</p>
        <p className="break-all text-sm text-white">{value}</p>
      </div>
      <CopyButton text={value}>Copy</CopyButton>
    </div>
  );
}
