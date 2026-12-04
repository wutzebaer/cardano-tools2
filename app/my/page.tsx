import { PageHeader } from "@components/ui";
import { Suspense } from "react";
import MyTokens from "./MyTokens";

export default function Page() {
  return (
    <>
      <PageHeader title="My wallet" art="tokens">The ADA and tokens of your wallet or of any addresses, and what they are worth</PageHeader>
      <Suspense>
        <MyTokens />
      </Suspense>
    </>
  );
}
