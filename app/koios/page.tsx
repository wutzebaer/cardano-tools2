import { POOL_TICKER } from "@cardano/pool";
import { ExternalLink, PageHeader } from "@components/ui";
import type { Metadata } from "next";
import KoiosDocs from "./KoiosDocs";

export const metadata: Metadata = {
  alternates: { canonical: "/koios" },
  title: "Koios API",
  description: "A public Koios API for Cardano mainnet, served by the stake pool behind Cardano Tools: no token needed, every endpoint can be tried on the page.",
};

export default function Page() {
  return (
    <>
      <PageHeader title="Koios API" art="koios">A public Koios API for Cardano mainnet, free to use and without a token</PageHeader>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-3 text-sm text-base-content/65">
          <p>
            Koios is a query layer many Cardano apps and wallets read chain data from. This instance is run by the stake pool [{POOL_TICKER}] on its own cardano-db-sync, at{" "}
            <code className="break-all font-mono text-[13px] text-base-content/80">https://koios.cardano-tools.io/api/v1</code>. Open an endpoint below and press Execute to try it. Per IP address up to 100 requests
            per 10 seconds and 50,000 per day are answered, a query is stopped after 30 seconds.
          </p>
          <p>The data comes from the same database as the rest of this site: when a note at the top of the page says the chain data is catching up or being rebuilt, the answers of this API are behind as well.</p>
          <div className="flex flex-wrap gap-2">
            <ExternalLink href="https://koios.rest/">About Koios</ExternalLink>
            <ExternalLink href="https://api.cardano-tools.io/swagger-ui/index.html">The API of Cardano Tools itself</ExternalLink>
          </div>
        </div>
        <KoiosDocs />
      </div>
    </>
  );
}
