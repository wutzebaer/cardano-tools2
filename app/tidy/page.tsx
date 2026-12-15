import { PageHeader } from "@components/ui";
import type { Metadata } from "next";
import TidyWallet from "./TidyWallet";

export const metadata: Metadata = {
  alternates: { canonical: "/tidy" },
  title: "Tidy wallet",
  description: "Clean up the UTxOs of a Cardano wallet: tokens bundled into few outputs, the ADA tied to them freed, and outputs set aside for collateral.",
};

export default function Page() {
  return (
    <>
      <PageHeader title="Tidy wallet" art="tidy">
        Clean up a wallet&apos;s outputs: bundle the tokens, free the ADA tied to them and set outputs aside for collateral
      </PageHeader>
      <TidyWallet />
    </>
  );
}
