import type { Metadata } from "next";
import { PageHeader } from "@components/ui";
import WalletStatement from "./WalletStatement";

export const metadata: Metadata = {
  title: "Cardano wallet statement",
  description: "Every transaction and staking reward of a Cardano wallet with its EUR or USD value at the time, as CSV for your tax return.",
  alternates: { canonical: "/statement" },
};

export default function Page() {
  return (
    <>
      <PageHeader title="Wallet statement" art="statement">Every transaction and staking reward of a wallet with its value at the time, e.g. for your tax return</PageHeader>
      <WalletStatement />
    </>
  );
}
