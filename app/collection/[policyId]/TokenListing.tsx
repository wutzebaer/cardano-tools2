import { assetNameFromHex } from "@cardano/hex";
import { toIpfsUrl } from "@cardano/ipfs";
import { assetId, getMinswapListing, MINSWAP_REPO } from "@cardano/minswap";
import { IS_MAINNET } from "@cardano/network";
import { getRegistryEntry } from "@cardano/tokenRegistry";
import IpfsImage from "@components/IpfsImage";
import { loadTokenUnits } from "@components/tokenUnits";
import { ExternalLink } from "@components/ui";
import MinswapSteps from "./MinswapSteps";
import Row from "./Row";

/** Where a fungible token stands on Minswap's list of verified tokens, and the way onto it. */
export default async function TokenListing({ policyId, assetNameHex, name, image, website, twitter }: { policyId: string; assetNameHex: string; name?: string; image?: string; website?: string; twitter?: string }) {
  const id = assetId(policyId, assetNameHex);
  const [units, registry, listing] = await Promise.all([loadTokenUnits(policyId, assetNameHex), IS_MAINNET ? getRegistryEntry(policyId, assetNameHex) : null, getMinswapListing(id)]);
  const title = name ?? registry?.name ?? assetNameFromHex(assetNameHex);
  const logo = registry?.logo ?? (image ? toIpfsUrl(image) : undefined);
  const ticker = units.ticker ?? registry?.ticker ?? "";

  return (
    <section className="surface flex flex-col gap-5 p-5">
      <div className="flex items-center gap-4">
        {logo ? <IpfsImage width="48" height="48" className="size-12 shrink-0 rounded-full object-cover" src={logo} alt="" unoptimized /> : null}
        <div className="min-w-0">
          <p className="section-label text-primary">Fungible token</p>
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          <p className="break-all font-mono text-xs text-base-content/55">{id}</p>
        </div>
      </div>

      <div className="flex flex-col">
        <Row state={listing === "verified" ? "done" : listing === null ? "unknown" : "open"} title="Verified on Minswap">
          {listing === "verified" ? (
            <>Done: the token is on Minswap&apos;s list of verified tokens. </>
          ) : listing === "unverified" ? (
            <>Minswap took the token off its list. Its team says why in the repository. </>
          ) : listing === null ? (
            <>GitHub did not answer. Try again in a minute. </>
          ) : (
            <>Not yet. Check the three conditions below, then follow the steps. </>
          )}
          <ExternalLink className="link inline-flex items-center gap-1 whitespace-nowrap" href={MINSWAP_REPO}>
            Minswap&apos;s list
          </ExternalLink>
        </Row>
        {listing === "verified" ? null : (
          <>
            <Row state={logo ? "done" : "open"} title="Logo">
              {logo ? (
                <>Found {registry?.logo ? "in the Cardano Token Registry" : "in the token's own metadata (CIP-68)"}.</>
              ) : (
                <>Minswap needs a logo in the Cardano Token Registry or in the token&apos;s CIP-68 metadata. This token has none.</>
              )}
            </Row>
            <Row state="unknown" title="A pool with at least 1,000 ADA on Minswap">
              Check it yourself on Minswap: search the token there and look at its pool. Without such a pool the request is turned down.
            </Row>
            <Row state="unknown" title="The policy ID, public">
              Post the policy ID on the project&apos;s X account, or show it on the start page of its website. Minswap checks that it is there.
            </Row>
          </>
        )}
      </div>

      {listing === "verified" ? null : <MinswapSteps id={id} policyId={policyId} decimals={units.decimals} found={{ project: title, ticker, website: website ?? registry?.url, twitter }} />}
    </section>
  );
}

/** DexHunter keeps its own list of verified tokens, but no way to get onto it is published: what is known, in one place. */
export function DexHunterNote() {
  return (
    <section className="surface flex flex-col gap-2 p-5 text-sm text-base-content/65">
      <h2 className="font-semibold text-white">DexHunter</h2>
      <p>
        DexHunter marks tokens as verified too, but it publishes no way to apply for it any more: its old list on GitHub has taken no request since 2024. Do not pay a fee there. Ask in its Discord how it works today.
      </p>
      <ExternalLink href="https://discord.gg/yBnTfnJEzv">Open the DexHunter Discord</ExternalLink>
    </section>
  );
}
