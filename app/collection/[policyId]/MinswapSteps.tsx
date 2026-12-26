"use client";

import { explorerTxUrl } from "@cardano/network";
import { MINSWAP_CATEGORIES, MINSWAP_FEE_ADA, MINSWAP_FEE_ADDRESS, MINSWAP_REPO, MINSWAP_SOCIALS, MinswapEntry, minswapEntryErrors, minswapFeeMessage, minswapNewFileUrl, minswapPullRequest, minswapYaml, MinswapSocial } from "@cardano/minswap";
import { payMinswapFee } from "@cardano/minswapFee";
import CopyButton from "@components/CopyButton";
import { ExternalLink, inputClass, Notice, secondaryButtonClass, StepNumber } from "@components/ui";
import { useWallet } from "@components/useWallet";
import { CheckCircleIcon, WalletIcon } from "@heroicons/react/24/outline";
import { ReactNode, useEffect, useState } from "react";

type Saved = { project: string; ticker: string; categories: string[]; socialLinks: Partial<Record<MinswapSocial, string>>; feeTxHash: string };

const storageKey = (id: string) => `minswap:${id}`;

/**
 * The way onto Minswap's list of verified tokens: the fee paid from the wallet with the message Minswap looks for, then
 * the token's file, which GitHub opens filled in, and the text of the pull request to copy. What the creator types and
 * the fee transaction are kept in this browser, so that a second visit goes on where the first one stopped.
 */
export default function MinswapSteps({ id, policyId, decimals, found }: { id: string; policyId: string; decimals: number; found: Pick<Saved, "project" | "ticker"> & { website?: string; twitter?: string } }) {
  const { wallet, connect, connecting } = useWallet();
  const [saved, setSaved] = useState<Saved>({ project: found.project, ticker: found.ticker, categories: [], socialLinks: { website: found.website, twitter: found.twitter }, feeTxHash: "" });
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

  const entry: MinswapEntry = { project: saved.project, categories: saved.categories, decimals, socialLinks: saved.socialLinks };
  const errors = minswapEntryErrors(entry);
  const tickerMissing = !saved.ticker.trim();
  const feeTxHash = saved.feeTxHash.trim();
  const feePaid = /^[0-9a-f]{64}$/.test(feeTxHash);
  const pullRequest = minswapPullRequest(saved.ticker, saved.project, feeTxHash);

  const pay = async () => {
    if (!wallet) return;
    setPayError(undefined);
    setPaying(true);
    try {
      update({ feeTxHash: await payMinswapFee(wallet.connection, policyId, saved.ticker) });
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
          <Input label="Project name" value={saved.project} onChange={(project) => update({ project })} placeholder="My project" />
          <Input label="Ticker" value={saved.ticker} onChange={(ticker) => update({ ticker })} placeholder="TICKER" />
          {MINSWAP_SOCIALS.map(([key, label]) => (
            <Input key={key} label={`${label} (if you have one)`} value={saved.socialLinks[key] ?? ""} onChange={(link) => update({ socialLinks: { ...saved.socialLinks, [key]: link } })} placeholder="https://…" />
          ))}
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-base-content/55">Categories, pick at least one</span>
          <div className="flex flex-wrap gap-2">
            {MINSWAP_CATEGORIES.map((category) => {
              const on = saved.categories.includes(category);
              return (
                <button
                  key={category}
                  type="button"
                  className={`btn btn-xs ${on ? "btn-primary" : "border-line bg-base-300"}`}
                  aria-pressed={on}
                  onClick={() => update({ categories: on ? saved.categories.filter((c) => c !== category) : [...saved.categories, category] })}
                >
                  {category}
                </button>
              );
            })}
          </div>
        </div>
        <p className="text-[12px] text-base-content/50">Decimals: {decimals}, as the token itself says. Minswap checks that they match.</p>
      </Step>

      <Step number={2} title={`Pay the fee of ${MINSWAP_FEE_ADA} ADA`}>
        <p>
          Minswap asks a one-time fee, paid with a message that names the token: <Code>{minswapFeeMessage(policyId, saved.ticker || "TICKER")}</Code>. The button builds exactly this payment, your wallet shows it before you sign. Tokens minted with Minswap&apos;s own mint
          tool pay nothing: then skip this step.
        </p>
        {feePaid ? (
          <p className="flex flex-wrap items-center gap-2 text-success">
            <CheckCircleIcon className="size-5" />
            Paid.
            <ExternalLink className="link text-sm" href={explorerTxUrl(feeTxHash)}>
              See the transaction
            </ExternalLink>
          </p>
        ) : wallet ? (
          <button type="button" className="btn btn-primary btn-sm" disabled={tickerMissing || paying} onClick={pay}>
            {paying ? <span className="loading loading-spinner loading-xs" /> : null}
            Pay {MINSWAP_FEE_ADA} ADA to Minswap
          </button>
        ) : (
          <button type="button" className={secondaryButtonClass} onClick={connect} disabled={connecting}>
            <WalletIcon className="size-4" />
            Connect wallet to pay
          </button>
        )}
        {tickerMissing && !feePaid ? <span className="text-[11px] text-warning">Type the ticker in step 1 first, it goes into the message.</span> : null}
        {payError ? <Notice tone="error">{payError}</Notice> : null}
        <p className="text-[12px] text-base-content/50">
          The fee goes to {MINSWAP_FEE_ADDRESS.slice(0, 12)}…{MINSWAP_FEE_ADDRESS.slice(-6)}, the address in{" "}
          <a className="link" href={`${MINSWAP_REPO}#pay-one-time-verification-fee`} target="_blank" rel="noopener noreferrer">
            Minswap&apos;s instructions
          </a>
          . Paid already? Paste the transaction hash here:
        </p>
        <input className={`${inputClass} font-mono text-xs`} value={saved.feeTxHash} onChange={(e) => update({ feeTxHash: e.target.value.trim().toLowerCase() })} placeholder="Transaction hash of the fee" spellCheck={false} />
      </Step>

      <Step number={3} title="Send the token's file to Minswap">
        {errors.length > 0 ? (
          <p className="text-warning">Step 1 still needs {errors.join(", ")}.</p>
        ) : !feePaid ? (
          <p className="text-warning">Pay the fee in step 2 first, its transaction goes into the request.</p>
        ) : (
          <>
            <p>You need a free GitHub account. Sign in on github.com first, then:</p>
            <ol className="ml-5 list-decimal space-y-1">
              <li>Click the button below. GitHub opens a new file with its name and content already filled in. Change nothing.</li>
              <li>
                Click the green button <b>Commit changes…</b> at the top right, then <b>Propose changes</b>.
              </li>
              <li>
                GitHub shows <b>Comparing changes</b>. Click <b>Create pull request</b>.
              </li>
              <li>Replace the title and the description with the two texts below, then click <b>Create pull request</b> once more.</li>
            </ol>
            <ExternalLink href={minswapNewFileUrl(id, minswapYaml(entry))}>Open the file on GitHub</ExternalLink>
            <div className="flex w-full flex-col gap-2">
              <CopyRow label="Title" value={pullRequest.title} />
              <CopyRow label="Description" value={pullRequest.body} />
            </div>
          </>
        )}
      </Step>

      <Step number={4} title="Wait for Minswap">
        <p>Minswap&apos;s team checks the request. Come back to this page: once the file is in their list, the Minswap line above turns green.</p>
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

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-base-300 px-1.5 py-0.5 font-mono text-white">{children}</code>;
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
        <p className="whitespace-pre-wrap break-all text-sm text-white">{value}</p>
      </div>
      <CopyButton text={value}>Copy</CopyButton>
    </div>
  );
}
