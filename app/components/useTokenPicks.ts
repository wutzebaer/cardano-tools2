"use client";

import { assetKey, WalletAsset } from "@cardano/assets";
import { formatUnits, parseUnits, shortenId } from "@cardano/format";
import { useMemo, useState } from "react";
import { useTokenLooks } from "./tokenLooks";
import { useTokenUnits } from "./useTokenUnits";

/** A token with an amount of it that the wallet can cover */
export interface PickedToken {
  key: string;
  asset: WalletAsset;
  /** In the smallest unit, as it goes on chain */
  quantity: bigint;
}

/**
 * The tokens of a wallet somebody picks for a transaction, and how much of each. Shown by `PickTokens`.
 * `assets` has to stay the same array between renders.
 */
export function useTokenPicks(stakeAddress: string, assets: WalletAsset[]) {
  const [rows, setRows] = useState<{ key: string; amount: string }[]>([]);
  const [picking, setPicking] = useState(false);
  const held = useMemo(() => new Map(assets.map((asset) => [assetKey(asset.policyId, asset.name), asset])), [assets]);
  const { looks, loading } = useTokenLooks(stakeAddress, held);
  const units = useTokenUnits(rows.map((row) => row.key));

  const picks = useMemo(
    () =>
      rows.map((row) => {
        const asset = held.get(row.key);
        const unit = units[row.key];
        // of a single token there is nothing to choose
        const quantity = asset?.quantity === 1n ? 1n : unit ? parseUnits(row.amount, unit.decimals) : null;
        const error = !asset
          ? "No longer in this wallet"
          : !unit || asset.quantity === 1n
            ? undefined
            : row.amount.trim() === ""
              ? "Enter an amount"
              : quantity == null
                ? unit.decimals > 0
                  ? `A number above 0 with at most ${unit.decimals} decimals`
                  : "Whole number ≥ 1"
                : quantity > asset.quantity
                  ? `Only ${formatUnits(asset.quantity, unit.decimals)} in wallet`
                  : undefined;
        return { ...row, asset, unit, quantity, error };
      }),
    [rows, held, units]
  );

  const tokens = useMemo(
    (): PickedToken[] => picks.flatMap(({ key, asset, unit, quantity, error }) => (asset && unit && quantity != null && !error ? [{ key, asset, quantity }] : [])),
    [picks]
  );

  /** A picked token as "12.5 NIGHT" */
  const label = ({ key, asset, quantity }: PickedToken) =>
    `${formatUnits(quantity, units[key]?.decimals ?? 0)} ${units[key]?.ticker ?? looks.get(key)?.name ?? shortenId(asset.policyId)}`;

  return {
    held,
    looks,
    loading,
    picks,
    units,
    /** The picks that can go into a transaction as they are */
    tokens,
    /** No pick is wrong or still being looked up */
    ready: tokens.length === picks.length,
    label,
    picking,
    setPicking,
    /** Picks a token, or puts it back */
    toggle: (key: string) => setRows((current) => (current.some((row) => row.key === key) ? current.filter((row) => row.key !== key) : [...current, { key, amount: "" }])),
    setAmount: (key: string, amount: string) => setRows((current) => current.map((row) => (row.key === key ? { ...row, amount } : row))),
    clear: () => {
      setRows([]);
      setPicking(false);
    },
  };
}

export type TokenPicks = ReturnType<typeof useTokenPicks>;
