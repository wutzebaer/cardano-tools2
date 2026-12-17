"use client";

import { getTokenDetails } from "@cardano/dbsync";
import { GiftToken } from "@cardano/gift";
import { assetNameFromHex } from "@cardano/hex";
import { formatUnits, shortenId } from "@cardano/format";
import { toIpfsUrl } from "@cardano/ipfs";
import { parseMetadata, tokenImage } from "@cardano/tokenMetadata";
import { technicalToken } from "@cardano/technicalToken";
import IpfsImage from "@components/IpfsImage";
import TokenImagePlaceholder from "@components/TokenImagePlaceholder";
import { useTokenUnits } from "@components/useTokenUnits";
import { useEffect, useState } from "react";

interface Shown {
  name?: string;
  image?: string;
}

/** Name and picture of a token from the chain index; a gift shows without them if the index does not answer. */
function useTokenLook(token: GiftToken) {
  const [look, setLook] = useState<{ key: string; shown: Shown } | null>(null);
  const key = `${token.policyId}.${token.name}`;
  useEffect(() => {
    let cancelled = false;
    getTokenDetails(token.policyId, token.name)
      .then((details) => {
        const metadata = parseMetadata(details.metadata, token.policyId, token.name);
        const name = typeof metadata.name === "string" ? metadata.name : undefined;
        if (!cancelled) setLook({ key, shown: { name, image: toIpfsUrl(tokenImage(metadata)) } });
      })
      .catch(() => !cancelled && setLook({ key, shown: {} }));
    return () => {
      cancelled = true;
    };
  }, [key, token.policyId, token.name]);
  return look?.key === key ? look.shown : null;
}

const tokenFallbackName = (token: GiftToken) => technicalToken(token.name)?.name || assetNameFromHex(token.name) || shortenId(token.policyId);

function GiftTokenTile({ token }: { token: GiftToken }) {
  const look = useTokenLook(token);
  const key = `${token.policyId}.${token.name}`;
  const unit = useTokenUnits([key])[key];
  const name = look?.name || tokenFallbackName(token);
  return (
    <li className="flex items-center gap-3 rounded-field border border-line bg-base-300/70 p-2 pr-4" title={`${token.policyId}.${token.name}`}>
      <div className="size-14 shrink-0 overflow-hidden rounded-field bg-base-300">
        {!look ? (
          <div className="skeleton size-14" />
        ) : look.image ? (
          <IpfsImage src={look.image} alt={name} width="112" height="112" className="size-14 object-cover" />
        ) : (
          <TokenImagePlaceholder />
        )}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{name}</p>
        {token.quantity !== 1n && unit ? <p className="text-xs tabular-nums text-base-content/65">× {formatUnits(token.quantity, unit.decimals)}</p> : null}
      </div>
    </li>
  );
}

/** The tokens of a gift, each with its picture. */
export default function GiftTokens({ tokens }: { tokens: GiftToken[] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {tokens.map((token) => (
        <GiftTokenTile key={`${token.policyId}${token.name}`} token={token} />
      ))}
    </ul>
  );
}
