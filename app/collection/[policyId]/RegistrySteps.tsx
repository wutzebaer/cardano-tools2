"use client";

import { REGISTRY_LOGO_MAX_BYTES, REGISTRY_REPO, REGISTRY_UPLOAD_URL, RegistryFields, registryFieldErrors, registryFileName } from "@cardano/registryEntry";
import { canSignRegistry, signedRegistryFile } from "@cardano/registrySign";
import CopyButton from "@components/CopyButton";
import { ExternalLink, inputClass, Notice, secondaryButtonClass, StepNumber, textareaClass } from "@components/ui";
import { ConnectedWallet, useWallet } from "@components/useWallet";
import { usePolicies } from "@/app/mint/usePolicies";
import { ArrowDownTrayIcon, WalletIcon } from "@heroicons/react/24/outline";
import { ReactNode, useState } from "react";

/**
 * The way into the Cardano Token Registry: the entry is signed here with the policy's key and saved as a file, which
 * goes to the registry as a pull request. Only a policy whose key this browser holds can sign; a browser wallet cannot.
 */
export default function RegistrySteps(props: { policyId: string; assetNameHex: string; name: string; ticker: string; url?: string; decimals: number }) {
  const { wallet, connect, connecting } = useWallet();
  if (!wallet) {
    return (
      <div className="flex flex-wrap items-center gap-3 text-sm text-base-content/65">
        <span>The entry has to be signed with the key of the token&apos;s policy. Connect the wallet you minted with to see whether this browser holds it.</span>
        <button type="button" className={secondaryButtonClass} onClick={connect} disabled={connecting}>
          {connecting ? <span className="loading loading-spinner loading-xs" /> : <WalletIcon className="size-4" />}
          Connect wallet
        </button>
      </div>
    );
  }
  return <WithWallet wallet={wallet} {...props} />;
}

function WithWallet({ wallet, policyId, assetNameHex, name, ticker, url, decimals }: { wallet: ConnectedWallet; policyId: string; assetNameHex: string; name: string; ticker: string; url?: string; decimals: number }) {
  const { policies, loading } = usePolicies(wallet);
  if (loading) return <span className="loading loading-spinner loading-sm text-primary" />;
  const policy = policies.find((candidate) => candidate.policyId === policyId);
  if (!canSignRegistry(policy)) {
    return (
      <Notice>
        {policy ? "Your wallet signs for this policy" : "This browser does not hold the key of this policy"}, and a browser wallet cannot make the signature the registry asks for: it only signs messages in a wrapper of its own. The
        registry needs the policy&apos;s signing key itself, used with the Cardano Foundation&apos;s tool <ExternalLink href="https://github.com/input-output-hk/offchain-metadata-tools">token-metadata-creator</ExternalLink>. Tokens
        minted here as CIP-68 do not need the registry: wallets read their name and logo from the chain.
      </Notice>
    );
  }
  return <Form policy={policy} assetNameHex={assetNameHex} found={{ name, ticker, url, decimals }} />;
}

function Form({ policy, assetNameHex, found }: { policy: Parameters<typeof signedRegistryFile>[0]; assetNameHex: string; found: { name: string; ticker: string; url?: string; decimals: number } }) {
  const [fields, setFields] = useState<RegistryFields>({ name: found.name, description: "", ticker: found.ticker, url: found.url ?? "", decimals: found.decimals });
  const [logoName, setLogoName] = useState<string>();
  const [file, setFile] = useState<string>();
  const [signError, setSignError] = useState<string>();
  const errors = registryFieldErrors(fields);
  const ready = Object.keys(errors).length === 0;
  const subject = `${policy.policyId}${assetNameHex}`;
  const update = (change: Partial<RegistryFields>) => {
    setFields((current) => ({ ...current, ...change }));
    // a changed field needs a new signature
    setFile(undefined);
  };

  const pickLogo = async (picked: File | undefined) => {
    setLogoName(picked?.name);
    update({ logo: picked ? new Uint8Array(await picked.arrayBuffer()) : undefined });
  };

  const sign = () => {
    setSignError(undefined);
    try {
      const text = signedRegistryFile(policy, assetNameHex, fields);
      setFile(text);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      link.download = registryFileName(subject);
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      setSignError(error instanceof Error ? error.message : "Signing failed.");
    }
  };

  const title = `Add ${fields.name.trim()}${fields.ticker?.trim() ? ` (${fields.ticker.trim()})` : ""}`;

  return (
    <div className="flex flex-col gap-6">
      <Step number={1} title="Describe the token">
        <p>This browser holds the key of the policy: it signs the entry, nothing leaves the page.</p>
        <div className="grid w-full gap-3 sm:grid-cols-2">
          <Input label="Name" error={errors.name} value={fields.name} onChange={(name) => update({ name })} />
          <Input label="Ticker (if it has one)" error={errors.ticker} value={fields.ticker ?? ""} onChange={(ticker) => update({ ticker })} placeholder="TICKER" />
          <Input label="Website (if you have one)" error={errors.url} value={fields.url ?? ""} onChange={(url) => update({ url })} placeholder="https://…" />
          <Input
            label="Decimals"
            error={errors.decimals}
            value={String(fields.decimals ?? 0)}
            onChange={(decimals) => update({ decimals: decimals.trim() === "" ? 0 : Number(decimals) })}
            hint="How many of the smallest units make one token, as a power of ten. 0 for whole tokens."
          />
        </div>
        <label className="flex w-full flex-col gap-1">
          <span className="text-xs text-base-content/55">Description</span>
          <textarea className={textareaClass} rows={3} value={fields.description} onChange={(e) => update({ description: e.target.value })} placeholder="What the token is for, in a sentence or two" />
          {errors.description && fields.description ? <span className="text-[11px] text-error">{errors.description}</span> : null}
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-base-content/55">Logo (if you have one): a PNG of at most {REGISTRY_LOGO_MAX_BYTES / 1000} KB, square works best</span>
          <input type="file" accept="image/png" className="file-input file-input-sm max-w-full" onChange={(e) => pickLogo(e.target.files?.[0])} />
          {errors.logo ? <span className="text-[11px] text-error">{errors.logo}</span> : logoName ? <span className="text-[11px] text-base-content/50">{logoName}</span> : null}
        </label>
      </Step>

      <Step number={2} title="Sign and save the file">
        <button type="button" className="btn btn-primary" onClick={sign} disabled={!ready}>
          <ArrowDownTrayIcon className="size-4" />
          Sign and download {registryFileName(subject).slice(0, 12)}….json
        </button>
        {!ready ? <span className="text-xs">Fill in name and description first.</span> : null}
        {signError ? <Notice tone="error">{signError}</Notice> : null}
        {file ? <span className="text-xs text-success">Signed and downloaded. Keep the file as it is: any change breaks the signatures.</span> : null}
      </Step>

      {file ? (
        <Step number={3} title="Send the file to the registry">
          <ol className="list-decimal space-y-1 pl-5">
            <li>Sign in to GitHub. Without an account, create one for free.</li>
            <li>
              <ExternalLink href={REGISTRY_UPLOAD_URL}>Open the registry&apos;s upload page</ExternalLink>. If GitHub asks, click <b className="text-white">Fork this repository</b> and open the page again.
            </li>
            <li>Drag the downloaded file into the page. Its name must stay as it is.</li>
            <li>
              At the bottom, keep <b className="text-white">Create a new branch</b> and click <b className="text-white">Propose changes</b>.
            </li>
            <li>
              On the next page click <b className="text-white">Create pull request</b>, paste the title below and click <b className="text-white">Create pull request</b> again.
            </li>
          </ol>
          <div className="flex w-full flex-col gap-2 rounded-field border border-line bg-base-300 p-3 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-base-content/55">Title</p>
              <p className="break-all text-sm text-white">{title}</p>
            </div>
            <CopyButton text={title}>Copy</CopyButton>
          </div>
        </Step>
      ) : null}

      {file ? (
        <Step number={4} title="Wait for the registry">
          <p>
            A check runs on the request and the Cardano Foundation looks at it. Once it is merged, wallets show the name and logo, and the registry line above turns green. The <ExternalLink href={REGISTRY_REPO}>registry&apos;s page</ExternalLink> shows
            the open requests.
          </p>
        </Step>
      ) : null}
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

function Input({ label, value, onChange, placeholder, error, hint }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; error?: string; hint?: string }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-base-content/55">{label}</span>
      <input className={inputClass} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      {error && value ? <span className="text-[11px] text-error">{error}</span> : hint ? <span className="text-[11px] text-base-content/45">{hint}</span> : null}
    </label>
  );
}
