"use client";

import { loadHandles } from "@cardano/handles";
import { isPaymentAddress, isStakeAddress } from "@cardano/validation";
import { useEffect, useMemo, useState } from "react";

/**
 * ADA Handles of the given stake or payment addresses, keyed by address. Addresses without a handle, or still being
 * asked for, are missing, so callers fall back to the address itself. What was asked for once stays known: a list that
 * is sorted or filtered keeps its handles and only asks for the addresses that are new in it.
 */
export function useHandles(addresses: (string | null | undefined)[]): Record<string, string> {
  /** null: the address has none */
  const [known, setKnown] = useState<Record<string, string | null>>({});
  // the list is usually built during render, the joined key keeps the effect from running on every one
  const missing = [...new Set(addresses.filter((address) => address != null && !(address in known) && (isStakeAddress(address) || isPaymentAddress(address))))].sort().join(",");

  useEffect(() => {
    if (!missing) return;
    let cancelled = false;
    const asked = missing.split(",");
    loadHandles(asked).then((handles) => {
      if (!cancelled) setKnown((before) => ({ ...before, ...Object.fromEntries(asked.map((address) => [address, handles[address] ?? null])) }));
    });
    return () => {
      cancelled = true;
    };
  }, [missing]);

  return useMemo(() => Object.fromEntries(Object.entries(known).filter((entry): entry is [string, string] => entry[1] != null)), [known]);
}

/** "$handle" when the wallet of the stake or payment address has one, otherwise undefined. */
export function useHandle(address: string | null | undefined): string | undefined {
  const handle = useHandles([address])[address ?? ""];
  return handle ? `$${handle}` : undefined;
}
