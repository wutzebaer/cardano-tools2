"use client";

import { isPolicyId } from "@cardano/validation";
import { Field, inputClass, secondaryButtonClass } from "@components/ui";
import { ConnectedWallet, useWallet } from "@components/useWallet";
import { usePolicies } from "@/app/mint/usePolicies";
import { ArrowRightIcon, WalletIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

/** The policy to look at: typed in, or one of the policies of the connected wallet. */
export default function PolicyLookup() {
  const router = useRouter();
  const { wallet, connect, connecting } = useWallet();
  const [policyId, setPolicyId] = useState("");
  const cleaned = policyId.trim().toLowerCase();
  const error = cleaned && !isPolicyId(cleaned) ? "A policy ID has 56 characters, 0–9 and a–f" : undefined;

  const open = (event: FormEvent) => {
    event.preventDefault();
    if (isPolicyId(cleaned)) router.push(`/collection/${cleaned}`);
  };

  return (
    <div className="flex flex-col gap-5">
      <form className="surface flex flex-col gap-3 p-5 sm:flex-row sm:items-start" onSubmit={open}>
        <Field label="Policy ID of the collection" error={error} className="flex-1" hint="Find it on the page of any of its NFTs, on this site or on a marketplace">
          <input className={`${inputClass} font-mono text-xs`} value={policyId} onChange={(e) => setPolicyId(e.target.value)} placeholder="e.g. 74c96498533931c6e88f81022e3b25f298189629a0e0abddce65dcaa" spellCheck={false} />
        </Field>
        <button type="submit" className="btn btn-primary sm:mt-5" disabled={!isPolicyId(cleaned)}>
          Check
          <ArrowRightIcon className="size-4" />
        </button>
      </form>

      <div className="surface flex flex-col gap-3 p-5">
        <h2 className="font-semibold text-white">Your policies</h2>
        {wallet ? (
          <WalletPolicies wallet={wallet} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-base-content/55">Connect the wallet you minted with, and pick the collection from its policies.</p>
            <button type="button" className={secondaryButtonClass} onClick={connect} disabled={connecting}>
              {connecting ? <span className="loading loading-spinner loading-xs" /> : <WalletIcon className="size-4" />}
              Connect wallet
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function WalletPolicies({ wallet }: { wallet: ConnectedWallet }) {
  const { policies, loading } = usePolicies(wallet);
  if (loading) return <span className="loading loading-spinner loading-sm text-primary" />;
  if (policies.length === 0) return <p className="text-sm text-base-content/55">This wallet has not minted anything yet. Type the policy ID above.</p>;
  return (
    <ul className="flex flex-col gap-2">
      {policies.map((policy) => (
        <li key={policy.policyId}>
          <Link href={`/collection/${policy.policyId}`} className="flex items-center justify-between gap-3 rounded-field border border-line bg-base-300 px-3 py-2 hover:border-line-strong">
            <span className="min-w-0">
              {policy.name ? <span className="block text-sm text-white">{policy.name}</span> : null}
              <span className="block truncate font-mono text-xs text-base-content/55">{policy.policyId}</span>
            </span>
            <ArrowRightIcon className="size-4 shrink-0 text-base-content/45" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
