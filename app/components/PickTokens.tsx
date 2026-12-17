"use client";

import { formatUnits, shortenId, unitsText } from "@cardano/format";
import { technicalToken } from "@cardano/technicalToken";
import { CheckIcon, PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useMemo } from "react";
import { TokenPicture } from "./tokenLooks";
import TokenPicker from "./TokenPicker";
import { amountClass, secondaryButtonClass } from "./ui";
import { TokenPicks } from "./useTokenPicks";

/**
 * Picks tokens of the wallet by their pictures and asks how much of each. With `policyId` it is about the tokens of that
 * policy alone: they are shown right away, without a button that opens them.
 */
export default function PickTokens({ picks, label = "Add tokens or NFTs", policyId }: { picks: TokenPicks; label?: string; policyId?: string }) {
  const { looks, loading, picking, setPicking, toggle, setAmount } = picks;
  const choice = useMemo(() => [...looks.values()].filter((look) => !policyId || look.asset.policyId === policyId), [looks, policyId]);
  const rows = picks.picks.filter((pick) => !policyId || pick.key.startsWith(`${policyId}.`));
  const pickedKeys = new Set(rows.map((row) => row.key));
  const open = policyId != null || picking;

  return (
    <>
      {/* above what is picked, so that the pictures stay where they are while the list below grows */}
      {policyId ? null : (
        <button type="button" className={`${secondaryButtonClass} w-fit`} aria-expanded={picking} onClick={() => setPicking(!picking)} disabled={choice.length === 0}>
          {picking ? <CheckIcon className="size-4" /> : <PlusIcon className="size-4" />}
          {picking ? "Done picking" : label}
        </button>
      )}
      {open && choice.length > 0 ? <TokenPicker looks={choice} loading={loading} picked={pickedKeys} onToggle={toggle} single={policyId != null} /> : null}
      {rows.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {rows.map(({ key, amount, asset, unit, error }) => {
            const look = looks.get(key);
            const single = asset?.quantity === 1n;
            const technical = technicalToken(key.split(".")[1]);
            const collection = policyId || look?.registry ? undefined : (look?.collection?.name ?? shortenId(key.split(".")[0], 8));
            return (
              <li key={key} className="flex flex-wrap items-center gap-3 rounded-field border border-line bg-base-300/70 p-2 sm:flex-nowrap">
                <div className="size-16 shrink-0 overflow-hidden rounded-field bg-base-300">{look ? <TokenPicture look={look} /> : null}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={look?.name}>
                    {look?.name ?? "No longer in this wallet"}
                  </p>
                  {collection ? <p className={`truncate text-xs text-base-content/55 ${look?.collection?.name ? "" : "font-mono"}`}>{collection}</p> : null}
                  {technical ? <p className="truncate text-xs text-base-content/55">{technical.note}</p> : null}
                  {asset && unit && !single ? (
                    <p className="text-[11px] text-base-content/45 tabular-nums">
                      {formatUnits(asset.quantity, unit.decimals)} {unit.ticker ?? ""} in wallet{unit.decimals === 0 ? ", no decimals known" : ""}
                    </p>
                  ) : null}
                </div>
                {/* a single token needs no amount typed */}
                {single ? null : (
                  <div className="order-last flex w-full flex-col gap-1 sm:order-none sm:w-60">
                    <div className="flex gap-2">
                      <input
                        className={amountClass}
                        type="number"
                        min="0"
                        step="any"
                        inputMode="decimal"
                        placeholder="Amount"
                        aria-label={`Amount of ${look?.name ?? "the token"}`}
                        value={amount}
                        disabled={!asset || !unit}
                        onChange={(e) => setAmount(key, e.target.value)}
                      />
                      <button type="button" className="btn border-line bg-base-300" disabled={!asset || !unit} onClick={() => asset && unit && setAmount(key, unitsText(asset.quantity, unit.decimals))}>
                        All
                      </button>
                    </div>
                    {error ? <span className="text-[11px] text-error">{error}</span> : null}
                    {asset && !unit ? <span className="text-[11px] text-base-content/45">Looking up its decimals…</span> : null}
                  </div>
                )}
                <button type="button" className="btn btn-ghost btn-square text-base-content/45 hover:text-error" onClick={() => toggle(key)} aria-label={`Remove ${look?.name ?? "token"}`}>
                  <XMarkIcon className="size-4" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </>
  );
}
