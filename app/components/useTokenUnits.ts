"use client";

import { assetKey } from "@cardano/assets";
import { formatUnits, shortenId } from "@cardano/format";
import { assetNameText } from "@cardano/readableName";
import { technicalToken } from "@cardano/technicalToken";
import { useEffect, useState } from "react";
import { loadTokenUnits, TokenUnits } from "./tokenUnits";

/** In which unit tokens are counted, by asset key. Missing while it is looked up. */
export function useTokenUnits(keys: string[]) {
  const [units, setUnits] = useState<Record<string, TokenUnits>>({});
  const missing = [...new Set(keys.filter((key) => !units[key]))].sort().join(",");
  useEffect(() => {
    if (!missing) return;
    let cancelled = false;
    Promise.all(
      missing.split(",").map(async (key) => {
        const [policyId, name] = key.split(".");
        // not known: the amount is then given as it is on chain, and the field says so
        return [key, await loadTokenUnits(policyId, name).catch((): TokenUnits => ({ decimals: 0 }))] as const;
      })
    ).then((entries) => {
      if (!cancelled) setUnits((known) => ({ ...known, ...Object.fromEntries(entries) }));
    });
    return () => {
      cancelled = true;
    };
  }, [missing]);
  return units;
}

interface TokenAmount {
  policyId: string;
  /** Asset name as hex */
  name: string;
  quantity: bigint;
}

/** Writes amounts of tokens as "12.5 NIGHT". No number while its unit is looked up: one in the smallest unit would be wrong. */
export function useTokenLabel(tokens: TokenAmount[]) {
  const units = useTokenUnits(tokens.map((token) => assetKey(token.policyId, token.name)));
  return (token: TokenAmount) => {
    const unit = units[assetKey(token.policyId, token.name)];
    const name = unit?.ticker || technicalToken(token.name)?.name || assetNameText(token.name) || shortenId(token.policyId);
    return `${unit ? formatUnits(token.quantity, unit.decimals) : "…"} ${name}`;
  };
}
