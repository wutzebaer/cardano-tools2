"use client";

import { answered } from "@cardano/answer";
import { assetKey, WalletAsset } from "@cardano/assets";
import { shortenId } from "@cardano/format";
import { toIpfsUrl } from "@cardano/ipfs";
import { assetNameText } from "@cardano/readableName";
import { technicalToken } from "@cardano/technicalToken";
import { RegistryListEntry, registrySubject } from "@cardano/tokenRegistry";
import { TokenListItem } from "@cardano/types";
import { CollectionInfo } from "@cardano/wayup";
import { useEffect, useMemo, useState } from "react";
import { loadAddressTokens } from "../my/loadTokens";
import IpfsImage from "./IpfsImage";
import TokenImagePlaceholder from "./TokenImagePlaceholder";

/** How a token of the wallet is shown. The wallet itself only knows its ids and how many there are. */
export interface TokenLook {
  key: string;
  asset: WalletAsset;
  name: string;
  image?: string;
  fingerprint?: string;
  registry?: RegistryListEntry;
  collection?: CollectionInfo;
}

/** Names, pictures and collections of the tokens of a wallet. Until they are loaded, or without them, the ids have to do. */
export function useTokenLooks(stakeAddress: string, assets: Map<string, WalletAsset>) {
  const [loaded, setLoaded] = useState<{
    stakeAddress: string;
    items: Map<string, TokenListItem>;
    registry: Record<string, RegistryListEntry>;
    collections: Record<string, CollectionInfo>;
  } | null>(null);

  useEffect(() => {
    if (!stakeAddress) return;
    let cancelled = false;
    answered(loadAddressTokens(stakeAddress))
      .then(({ tokens, registry, collections }) => ({ stakeAddress, items: new Map(tokens.map((token) => [assetKey(token.maPolicyId, token.maName), token])), registry, collections }))
      .catch(() => ({ stakeAddress, items: new Map<string, TokenListItem>(), registry: {}, collections: {} }))
      .then((result) => {
        if (!cancelled) setLoaded(result);
      });
    return () => {
      cancelled = true;
    };
  }, [stakeAddress]);

  const current = loaded?.stakeAddress === stakeAddress ? loaded : null;
  const looks = useMemo(
    () =>
      new Map(
        [...assets].map(([key, asset]): [string, TokenLook] => {
          const item = current?.items.get(key);
          const registry = current?.registry[registrySubject({ maPolicyId: asset.policyId, maName: asset.name })];
          const name = item?.name || registry?.name || technicalToken(asset.name)?.name || assetNameText(asset.name) || shortenId(asset.name);
          return [key, { key, asset, name, fingerprint: item?.maFingerprint, image: toIpfsUrl(item?.image) || undefined, registry, collection: current?.collections[asset.policyId] }];
        })
      ),
    [assets, current]
  );
  return { looks, loading: Boolean(stakeAddress) && !current };
}

/** The picture of a token as a square that fills its parent. */
export function TokenPicture({ look }: { look: TokenLook }) {
  if (look.image) return <IpfsImage width="192" height="192" className="aspect-square w-full object-cover object-top" src={look.image} alt="" />;
  // the logo of the token registry: often dark on a clear ground, so it gets a white one
  if (look.registry) {
    const subject = registrySubject({ maPolicyId: look.asset.policyId, maName: look.asset.name });
    return <IpfsImage width="192" height="192" className="aspect-square w-full bg-white object-contain p-[12%]" src={`/registry-logo/${subject}`} alt="" unoptimized />;
  }
  return <TokenImagePlaceholder kind={technicalToken(look.asset.name)?.kind} />;
}
