"use client";

import { CheckIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import { useEffect, useRef, useState } from "react";

export interface PolicyChoice {
  policyId: string;
  /** The collection's name, if one is known. */
  name?: string;
  /** A short note after the ID, such as when the policy locks. */
  detail?: string;
  disabled?: boolean;
}

/** How a policy is shown wherever one is picked: its name, and below it the ID in small type with what else is worth knowing. */
export function PolicyChoiceText({ policy }: { policy: PolicyChoice }) {
  return (
    <span className="block min-w-0">
      <span className="block truncate text-sm text-white">{policy.name || "No name yet"}</span>
      <span className="block truncate font-mono text-[11px] text-base-content/50">
        {policy.policyId}
        {policy.detail ? <span className="font-sans"> · {policy.detail}</span> : null}
      </span>
    </span>
  );
}

/** A list to pick one policy from, each shown with its name over its ID, which a plain select cannot do. */
export default function PolicyPicker({ policies, value, onChange, label = "Policy" }: { policies: PolicyChoice[]; value: string | null; onChange: (policyId: string) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const selected = policies.find((policy) => policy.policyId === value);

  // a click anywhere else closes the list
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div ref={root} className="relative min-w-0 flex-1" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      <button
        type="button"
        className="flex w-full items-center justify-between gap-3 rounded-field border border-line bg-base-300 px-3 py-2 text-left hover:border-line-strong"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen(!open)}
      >
        {selected ? <PolicyChoiceText policy={selected} /> : <span className="text-sm text-base-content/55">Pick a policy</span>}
        <ChevronDownIcon className={`size-4 shrink-0 text-base-content/55 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <ul role="listbox" aria-label={label} className="absolute top-full z-20 mt-1 max-h-80 w-full divide-y divide-line overflow-y-auto rounded-field border border-line bg-base-200 p-1 shadow-xl">
          {policies.map((policy) => (
            <li key={policy.policyId} role="option" aria-selected={policy.policyId === value} aria-disabled={policy.disabled}>
              <button
                type="button"
                className="flex w-full items-center justify-between gap-3 rounded-field px-2 py-2 text-left hover:bg-base-300 disabled:cursor-not-allowed disabled:opacity-45"
                disabled={policy.disabled}
                onClick={() => {
                  onChange(policy.policyId);
                  setOpen(false);
                }}
              >
                <PolicyChoiceText policy={policy} />
                {policy.policyId === value ? <CheckIcon className="size-4 shrink-0 text-primary" /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
