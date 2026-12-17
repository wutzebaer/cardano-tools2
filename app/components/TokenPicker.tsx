"use client";

import { formatUnits, shortenId } from "@cardano/format";
import { cip67Label } from "@cardano/hex";
import { CheckIcon } from "@heroicons/react/24/outline";
import { useMemo, useState } from "react";
import { Verified } from "./JpgStoreIcons";
import { groupTokens, searchTokens } from "./tokenGroups";
import { TokenLook, TokenPicture } from "./tokenLooks";
import { Clearable } from "./ui";

/** A large collection starts with this many tokens, the rest on demand: every tile loads a picture */
const TILES_SHOWN = 24;

/** How much there is of a token. Nothing where its decimals are only in its own metadata (CIP-68): those are read once it is picked */
function heldText({ asset, registry }: TokenLook) {
  if (asset.quantity === 1n || (!registry && cip67Label(asset.name) === 333)) return null;
  return `${formatUnits(asset.quantity, registry?.decimals ?? 0)} ${registry?.ticker ?? ""}`;
}

/** The tokens of a wallet as pictures, grouped by collection. A click picks a token or puts it back. `single` is for the tokens of one policy: no headings, and a search only where there are many. */
export default function TokenPicker({ looks, loading, picked, onToggle, single = false }: { looks: TokenLook[]; loading: boolean; picked: Set<string>; onToggle: (key: string) => void; single?: boolean }) {
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const groups = useMemo(() => groupTokens(searchTokens(looks, query)), [looks, query]);

  return (
    <div className="flex flex-col gap-3 rounded-box border border-line bg-base-300/40 p-3">
      <div className={`items-center gap-3 ${single && looks.length <= TILES_SHOWN && !loading ? "hidden" : "flex"}`}>
        <Clearable value={query} onClear={() => setQuery("")} className="grow">
          <input className="input input-sm w-full border-line bg-base-300" placeholder="Search by name, collection or policy id" aria-label="Search tokens" value={query} onChange={(e) => setQuery(e.target.value)} />
        </Clearable>
        {loading ? <span className="loading loading-spinner loading-xs text-primary" aria-label="Loading the pictures" /> : null}
      </div>
      {/* every group is as wide as its tiles, so that small ones stand next to each other */}
      <div className="flex max-h-[28rem] flex-wrap content-start gap-x-4 gap-y-5 overflow-y-auto pr-1 [--tile:5.25rem] sm:[--tile:6.5rem]">
        {groups.map((group) => {
          const shown = opened.has(group.key) ? group.tokens : group.tokens.slice(0, TILES_SHOWN);
          return (
            <section key={group.key} className="flex max-w-full flex-col gap-2" style={{ width: `calc(var(--tile) * ${shown.length} + 0.5rem * ${shown.length - 1})` }}>
              <h3 className={`items-center gap-1.5 text-sm font-medium ${single ? "hidden" : "flex"}`} title={[group.title, group.policyId].filter(Boolean).join(" · ")}>
                <span className={`truncate ${group.title ? "" : "font-mono text-xs"}`}>{group.title ?? shortenId(group.policyId ?? "", 8)}</span>
                {group.verified ? <Verified className="size-4 shrink-0" /> : null}
                <span className="text-xs font-normal text-base-content/45">{group.tokens.length}</span>
              </h3>
              <div className="grid grid-cols-[repeat(auto-fill,var(--tile))] gap-2">
                {shown.map((look) => {
                  const isPicked = picked.has(look.key);
                  const held = heldText(look);
                  return (
                    <button
                      key={look.key}
                      type="button"
                      aria-pressed={isPicked}
                      title={[look.name, look.fingerprint].filter(Boolean).join("\n")}
                      onClick={() => onToggle(look.key)}
                      className={`relative flex flex-col overflow-hidden rounded-field border bg-base-200 text-left transition-colors ${isPicked ? "border-primary ring-1 ring-primary" : "border-line hover:border-line-strong"}`}
                    >
                      <TokenPicture look={look} />
                      {isPicked ? (
                        <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-content">
                          <CheckIcon className="size-3.5" strokeWidth={3} />
                        </span>
                      ) : null}
                      <span className="flex w-full flex-col px-2 py-1.5">
                        <span className="truncate text-xs font-medium">{look.name}</span>
                        {held ? <span className="truncate text-[11px] text-base-content/55 tabular-nums">{held}</span> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
              {shown.length < group.tokens.length ? (
                <button type="button" className="w-fit text-xs text-primary hover:underline" onClick={() => setOpened(new Set([...opened, group.key]))}>
                  Show all {group.tokens.length}
                </button>
              ) : null}
            </section>
          );
        })}
        {groups.length === 0 ? <p className="text-sm text-base-content/55">No token matches.</p> : null}
      </div>
    </div>
  );
}
