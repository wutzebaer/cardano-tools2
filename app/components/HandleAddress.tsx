"use client";

import { getAddressByHandle } from "@cardano/dbsync";
import { useEffect, useState } from "react";

/** What an address field holds: the address to use, which a `$handle` has to be looked up for. */
export interface AddressInput {
  /** The payment address typed or the one the handle lies at, empty while it is looked up or if there is none */
  address: string;
  /** The handle that was typed, with its `$` */
  handle?: string;
  /** The handle is being looked up */
  resolving: boolean;
  /** Set for a handle nobody holds */
  error?: string;
}

/**
 * An address field that takes an ADA Handle as well: `$name` stands for the payment address the handle lies at right
 * now. What is sent there reaches whoever holds the handle at that moment, so the field shows the address it found.
 */
export function useAddressInput(input: string): AddressInput {
  const typed = input.trim();
  const handle = typed.startsWith("$") ? typed.toLowerCase() : undefined;
  const [found, setFound] = useState<{ handle: string; address: string | null } | null>(null);

  useEffect(() => {
    if (!handle || handle.length < 2) return;
    let cancelled = false;
    // waits for a pause in typing
    const timer = setTimeout(() => {
      getAddressByHandle(handle.slice(1))
        .then((holder) => holder?.paymentAddress ?? null)
        .catch(() => null)
        .then((address) => {
          if (!cancelled) setFound({ handle, address });
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [handle]);

  if (!handle) return { address: typed, resolving: false };
  if (handle.length < 2) return { address: "", handle, resolving: false, error: "Enter the name of the handle" };
  if (found?.handle !== handle) return { address: "", handle, resolving: true };
  return found.address ? { address: found.address, handle, resolving: false } : { address: "", handle, resolving: false, error: `The handle ${handle} was not found` };
}

/** Below an address field: the address a typed handle stands for, in full, to be compared before anything is sent. */
export function HandleNote({ input }: { input: AddressInput }) {
  if (!input.handle || input.error) return null;
  return input.resolving ? (
    <span className="text-[11px] text-base-content/45">Looking up {input.handle}…</span>
  ) : (
    <span className="text-[11px] text-base-content/55">
      {input.handle} is held at <span className="break-all font-mono text-base-content/80">{input.address}</span>
    </span>
  );
}
