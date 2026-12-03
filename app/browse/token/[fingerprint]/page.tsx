import TokenDetail from "@components/TokenDetail";
import { Loading } from "@components/ui";
import { Suspense } from "react";

// rendered per visit and sent in parts: the answers themselves are cached for a few seconds by their requests
async function page({ params }: { params: Promise<{ fingerprint: string }> }) {
  const { fingerprint } = await params;
  return (
    <Suspense key={fingerprint} fallback={<Loading>Loading token</Loading>}>
      <TokenDetail fingerprint={fingerprint} />
    </Suspense>
  );
}

export default page;
