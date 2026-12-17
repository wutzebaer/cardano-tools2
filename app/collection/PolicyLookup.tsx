"use client";

import { isPolicyId } from "@cardano/validation";
import { inputClass, secondaryButtonClass } from "@components/ui";
import { ConnectedWallet, useWallet } from "@components/useWallet";
import { usePolicies } from "@/app/mint/usePolicies";
import { PolicyChoiceText } from "@components/PolicyPicker";
import { ArrowRightIcon, CheckIcon, WalletIcon } from "@heroicons/react/24/outline";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";

/**
 * The policy to look at: typed or pasted, or picked from the policies of the connected wallet, which open below the field.
 * On the page of a policy it stays on top with that policy in it, so that the next one is a click away.
 */
export default function PolicyLookup({ current = "" }: { current?: string }) {
  const router = useRouter();
  const { wallet, connect, connecting } = useWallet();
  const [policyId, setPolicyId] = useState(current);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLFormElement>(null);
  const cleaned = policyId.trim().toLowerCase();
  const error = cleaned && !isPolicyId(cleaned) && cleaned.length >= 56 ? "A policy ID has 56 characters, 0–9 and a–f" : undefined;

  // a click anywhere else closes the list
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const filter = cleaned === current ? "" : cleaned;

  const go = (id: string) => {
    setPolicyId(id);
    setOpen(false);
    if (id !== current) router.push(`/collection/${id}`);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isPolicyId(cleaned)) go(cleaned);
  };

  return (
    <form ref={root} className="surface flex flex-col gap-3 p-5 sm:flex-row sm:items-start" onSubmit={submit}>
      <label className="relative flex flex-1 flex-col gap-1">
        <span className="text-xs text-base-content/55">Policy ID of the collection</span>
        <input
          className={`${inputClass} font-mono text-xs`}
          value={policyId}
          onChange={(e) => {
            setPolicyId(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder="Paste a policy ID, or pick one of yours"
          spellCheck={false}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls="your-policies"
        />
        {error ? <span className="text-[11px] text-error">{error}</span> : null}
        <span className="text-[11px] text-base-content/45">Find it on the page of any of its NFTs, on this site or on a marketplace</span>
        {open ? (
          <div id="your-policies" className="absolute top-[4.25rem] z-20 w-full rounded-field border border-line bg-base-200 p-2 shadow-xl">
            {wallet ? (
              <WalletPolicies wallet={wallet} filter={filter} current={current} onPick={go} />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1.5">
                <span className="text-sm text-base-content/55">Connect the wallet you minted with to pick one of its policies.</span>
                <button type="button" className={secondaryButtonClass} onClick={connect} disabled={connecting}>
                  {connecting ? <span className="loading loading-spinner loading-xs" /> : <WalletIcon className="size-4" />}
                  Connect wallet
                </button>
              </div>
            )}
          </div>
        ) : null}
      </label>
      <button type="submit" className="btn btn-primary sm:mt-5" disabled={!isPolicyId(cleaned) || cleaned === current}>
        Check
        <ArrowRightIcon className="size-4" />
      </button>
    </form>
  );
}

function WalletPolicies({ wallet, filter, current, onPick }: { wallet: ConnectedWallet; filter: string; current: string; onPick: (policyId: string) => void }) {
  const { policies, loading } = usePolicies(wallet);
  if (loading) {
    return (
      <div className="flex justify-center py-3">
        <span className="loading loading-spinner loading-sm text-primary" />
      </div>
    );
  }
  const matches = policies.filter((policy) => !filter || policy.policyId.includes(filter) || policy.name?.toLowerCase().includes(filter));
  if (matches.length === 0) {
    return <p className="px-2 py-1.5 text-sm text-base-content/55">{policies.length === 0 ? "This wallet has not minted anything yet. Paste the policy ID." : "None of your policies matches. Press Check to look at this one."}</p>;
  }
  return (
    <ul role="listbox" className="max-h-80 divide-y divide-line overflow-y-auto">
      {matches.map((policy) => (
        <li key={policy.policyId} role="option" aria-selected={policy.policyId === current}>
          <button type="button" className="flex w-full items-center justify-between gap-3 rounded-field px-2 py-2 text-left hover:bg-base-300" onClick={() => onPick(policy.policyId)}>
            <PolicyChoiceText policy={policy} />
            {policy.policyId === current ? <CheckIcon className="size-4 shrink-0 text-primary" /> : <ArrowRightIcon className="size-4 shrink-0 text-base-content/45" />}
          </button>
        </li>
      ))}
    </ul>
  );
}
