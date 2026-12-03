import TokenOverlay from "@/app/browse/TokenOverlay";
import TokenDetail from "@components/TokenDetail";
import { Loading } from "@components/ui";
import { Suspense } from "react";

export default async function InterceptedTokenPage({
  params,
}: {
  params: Promise<{ fingerprint: string }>;
}) {
  const { fingerprint } = await params;
  return (
    <TokenOverlay>
      <Suspense key={fingerprint} fallback={<Loading>Loading token</Loading>}>
        <TokenDetail fingerprint={fingerprint} closeOverlay />
      </Suspense>
    </TokenOverlay>
  );
}
