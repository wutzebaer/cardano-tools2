import TelegramStart from "@components/TelegramStart";
import { PageHeader } from "@components/ui";
import type { Metadata } from "next";
import { QUANTUM_START } from "../alerts/alertLogic";
import MoveWallet from "./MoveWallet";

export const metadata: Metadata = {
  alternates: { canonical: "/close" },
  title: "Close wallet",
  description: "Empty a Cardano wallet into a new one: all ADA and tokens in one go, with the staking deposit and rewards if you stop staking.",
};

export default function Page() {
  return (
    <>
      <PageHeader title="Close wallet" art="close">
        Give up a wallet: send everything it holds to a new address, tokens included, and stop staking on the way out
      </PageHeader>
      <MoveWallet />
      <section className="surface mt-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold">Planned: moving to a quantum-safe address</h2>
          <p className="mt-1 text-sm text-base-content/65">
            Cardano and its wallets do not support quantum-safe addresses yet, and there is no date. Once they do, you will be able to move your wallet to one here. The Telegram bot can
            write to you when it is ready.
          </p>
        </div>
        <TelegramStart message={QUANTUM_START}>Tell me on Telegram</TelegramStart>
      </section>
    </>
  );
}
