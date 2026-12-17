"use client";

import { assetsInUtxos, WalletAsset } from "@cardano/assets";
import { DEAD_ADDRESS, BurnItem, burnTokens, findReferenceUtxos, referenceNameFor } from "@cardano/burn";
import { getPolicyCollection, getTokenDetails } from "@cardano/dbsync";
import { burnTokens as burnDropTokensOf, DropState, loadDrop } from "@cardano/drop";
import { MAX_BURNS } from "@cardano/dropTx";
import { USER_LABEL } from "@cardano/dropScript";
import { policySecondsLeft } from "@cardano/mint";
import { explorerAddressUrl } from "@cardano/network";
import { walletUtxos } from "@cardano/transaction";
import { MintPolicy } from "@cardano/types";
import { assetNameFromHex } from "@cardano/hex";
import ConnectWallet from "@components/ConnectWallet";
import PickTokens from "@components/PickTokens";
import TxResult from "@components/TxResult";
import { ExternalLink, Notice } from "@components/ui";
import { useTokenPicks } from "@components/useTokenPicks";
import { ConnectedWallet } from "@components/useWallet";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { usePolicies } from "../mint/usePolicies";

const LOCKED_SCRIPT = '{"type": "all", "scripts": [{"type": "before", "slot": 0}]}';

/** One array for a wallet that is not read yet, so that it stays the same between renders */
const NO_ASSETS: WalletAsset[] = [];

/** Adds the reference NFT of CIP-68 tokens whose whole supply gets burned, so its locked ADA comes back. */
async function withReferences(wallet: ConnectedWallet, policy: MintPolicy, items: BurnItem[]): Promise<BurnItem[]> {
  if (!items.some((item) => referenceNameFor(item.asset.name))) {
    return items;
  }
  try {
    const references = await findReferenceUtxos(wallet.connection, policy, wallet.keyHashes);
    return await Promise.all(
      items.map(async (item) => {
        const reference = references.get(referenceNameFor(item.asset.name) ?? "");
        if (!reference) return item;
        const details = await getTokenDetails(policy.policyId, item.asset.name);
        return BigInt(details.totalSupply) === item.amount ? { ...item, reference } : item;
      })
    );
  } catch {
    // without chain data only the tokens themselves are burned
    return items;
  }
}

/** Drops looked up for the tokens of a wallet at most, each takes a request. */
const MAX_DROPS = 40;

interface DropTokens {
  state: DropState;
  /** The name the seller registered for the collection, if any */
  name?: string;
  assets: WalletAsset[];
}

/**
 * The tokens of the wallet that come from a drop whose tokens may be burned. Their policy is the contract of the drop,
 * which lets the owner of a token burn it and returns the deposit of its metadata.
 */
async function loadDropTokens(assets: WalletAsset[], ownPolicies: Set<string>): Promise<DropTokens[]> {
  const byPolicy = new Map<string, WalletAsset[]>();
  for (const asset of assets) {
    // the wallet's own policies are no drops, they are listed above
    if (ownPolicies.has(asset.policyId)) continue;
    // the tokens people bought, and the royalty token the seller got when creating the drop
    if (!asset.name.startsWith(USER_LABEL) && asset.name !== "") continue;
    byPolicy.set(asset.policyId, [...(byPolicy.get(asset.policyId) ?? []), asset]);
  }
  const found = await Promise.all(
    [...byPolicy.entries()].slice(0, MAX_DROPS).map(async ([policyId, held]) => {
      // most policies are no drop, and one that cannot be read is left out
      const state = await loadDrop(policyId).catch(() => null);
      if (!state?.config.burnable) return [];
      return [{ state, name: (await getPolicyCollection(policyId))?.name, assets: held }];
    })
  );
  return found.flat();
}

function Burn({ wallet }: { wallet: ConnectedWallet }) {
  const { policies, loading: policiesLoading } = usePolicies(wallet);
  const [loaded, setLoaded] = useState<{ wallet: ConnectedWallet; assets: WalletAsset[] } | null>(null);
  const [reload, setReload] = useState(0);
  const [burning, setBurning] = useState<string | null>(null);
  const [txHashes, setTxHashes] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    walletUtxos(wallet.connection).then((utxos) => {
      if (!cancelled) setLoaded({ wallet, assets: assetsInUtxos(utxos) });
    });
    return () => {
      cancelled = true;
    };
  }, [wallet, reload]);

  const assets = loaded?.wallet === wallet ? loaded.assets : null;
  const picks = useTokenPicks(wallet.stakeAddress, assets ?? NO_ASSETS);

  const [drops, setDrops] = useState<DropTokens[]>([]);
  useEffect(() => {
    if (!assets) return;
    let cancelled = false;
    loadDropTokens(assets, new Set(policies.map((policy) => policy.policyId))).then((found) => {
      if (!cancelled) setDrops(found);
    });
    return () => {
      cancelled = true;
    };
  }, [assets, policies]);

  const groups = useMemo(() => {
    const burnable = policies.filter((policy) => policySecondsLeft(policy) > 0);
    return burnable
      .map((policy) => ({ policy, assets: (assets ?? []).filter((asset) => asset.policyId === policy.policyId) }))
      .filter((group) => group.assets.length > 0);
  }, [policies, assets]);

  const otherTokens = (assets?.length ?? 0) - groups.reduce((sum, group) => sum + group.assets.length, 0) - drops.reduce((sum, drop) => sum + drop.assets.length, 0);

  /** What is picked of a policy, and whether all of it can be burned as it stands */
  const selectedOf = (policyId: string) => {
    const picked = picks.picks.filter((pick) => pick.key.startsWith(`${policyId}.`));
    const tokens = picks.tokens.filter((token) => token.asset.policyId === policyId);
    return { count: picked.length, ready: picked.length > 0 && tokens.length === picked.length, tokens, items: tokens.map(({ asset, quantity }): BurnItem => ({ asset, amount: quantity })) };
  };

  const burn = async (policy: MintPolicy) => {
    const { tokens, items } = selectedOf(policy.policyId);
    if (!confirm(`Burn ${tokens.map(picks.label).join(", ")}?\n\nThis cannot be undone.`)) return;
    setBurning(policy.policyId);
    try {
      const txHash = await burnTokens(wallet.connection, policy, await withReferences(wallet, policy, items), wallet.keyHashes);
      setTxHashes([txHash]);
      picks.clear();
    } finally {
      setBurning(null);
    }
  };

  const burnDropTokens = async (drop: DropTokens) => {
    const { tokens, items: selected } = selectedOf(drop.state.drop.policyId);
    const items = selected.filter((item) => item.asset.name !== "");
    const royaltyToken = selected.length > items.length;
    const question = [
      `Burn ${tokens.map(picks.label).join(", ")}?`,
      ...(items.length ? ["Bought tokens are destroyed for good and nobody can buy them again. You get back the deposit of their metadata, about 1.5 ADA each. The price you paid is not returned."] : []),
      ...(royaltyToken ? ["Burning the royalty token changes nothing about the royalties and the name of the collection, which its mint set. You get back the ADA it holds."] : []),
    ].join("\n\n");
    if (!confirm(question)) return;
    setBurning(drop.state.drop.policyId);
    try {
      setTxHashes([await burnDropTokensOf(wallet.connection, drop.state, items.map((item) => assetNameFromHex(item.asset.name)), royaltyToken)]);
      picks.clear();
    } finally {
      setBurning(null);
    }
  };

  if (txHashes.length > 0) {
    return (
      <TxResult
        title="Burn submitted"
        txHashes={txHashes}
        onReset={() => {
          setTxHashes([]);
          setReload(reload + 1);
        }}
        resetLabel="Burn more"
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {!assets || policiesLoading ? (
        <div className="flex justify-center py-8">
          <span className="loading loading-spinner loading-md text-primary" />
        </div>
      ) : groups.length === 0 && drops.length === 0 ? (
        <div className="surface px-6 py-16 text-center text-sm text-base-content/55">
          Your wallet holds no tokens of a policy you can still sign for.
        </div>
      ) : null}

      {groups.map(({ policy }) => {
        const selected = selectedOf(policy.policyId);
        return (
          <section key={policy.policyId} className="surface flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="section-label">{policy.name ?? "Policy"}</p>
                <p className="break-all font-mono text-xs text-base-content/45">{policy.policyId}</p>
              </div>
              <button className="btn btn-error btn-sm" disabled={!selected.ready || burning != null} onClick={() => burn(policy)}>
                {burning === policy.policyId ? <span className="loading loading-spinner loading-xs" /> : null}
                Burn {selected.count || ""} selected
              </button>
            </div>
            <PickTokens picks={picks} policyId={policy.policyId} />
          </section>
        );
      })}

      {drops.map((drop) => {
        const selected = selectedOf(drop.state.drop.policyId);
        const tooMany = selected.items.filter((item) => item.asset.name !== "").length > MAX_BURNS;
        return (
          <section key={drop.state.drop.policyId} className="surface flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="section-label">
                  <Link className="hover:text-base-content" href={`/drop/${drop.state.drop.policyId}`}>
                    {drop.name ?? "Drop"}
                  </Link>
                </p>
                <p className="break-all font-mono text-xs text-base-content/45">{drop.state.drop.policyId}</p>
              </div>
              <div className="flex items-center gap-3">
                {tooMany ? <span className="text-xs text-warning">At most {MAX_BURNS} at a time</span> : null}
                <button className="btn btn-error btn-sm" disabled={!selected.ready || tooMany || burning != null} onClick={() => burnDropTokens(drop)}>
                  {burning === drop.state.drop.policyId ? <span className="loading loading-spinner loading-xs" /> : null}
                  Burn {selected.count || ""} selected
                </button>
              </div>
            </div>
            <PickTokens picks={picks} policyId={drop.state.drop.policyId} />
          </section>
        );
      })}

      {otherTokens > 0 ? (
        <Notice>
          {otherTokens} other token{otherTokens === 1 ? "" : "s"} in your wallet cannot be burned here: the policy is locked or signed by a key that is neither in your
          wallet nor imported.
        </Notice>
      ) : null}

      <details className="surface p-5 text-sm">
        <summary className="cursor-pointer font-medium">Tokens of a locked or foreign policy: the dead address</summary>
        <div className="mt-3 flex flex-col gap-3 text-base-content/65">
          <p>Tokens of a policy you cannot sign for cannot be burned, only locked away forever. Whatever is sent to this address never comes out again, but the tokens stay in the total supply.</p>
          <p className="break-all font-mono text-xs">{DEAD_ADDRESS}</p>
          <p>
            It is the address of the script <span className="font-mono text-xs">{LOCKED_SCRIPT}</span>, which is only valid before slot 0 and can therefore never spend
            anything. Verify it with <span className="font-mono text-xs">cardano-cli address build --payment-script-file locked_script.json</span>.
          </p>
          <div>
            <ExternalLink href={explorerAddressUrl(DEAD_ADDRESS)}>cexplorer</ExternalLink>
          </div>
        </div>
      </details>
    </div>
  );
}

export default function BurnTokens() {
  return <ConnectWallet message="Connect a wallet to burn tokens of policies signed by your wallet key.">{(wallet) => <Burn wallet={wallet} />}</ConnectWallet>;
}
