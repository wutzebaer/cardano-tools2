"use client";

import { ConnectedWallet, useWallet } from "@components/useWallet";
import { WalletIcon } from "@heroicons/react/24/outline";
import { ReactNode } from "react";

/** Renders its children with the connected wallet, or a card that asks to connect one. */
export default function ConnectWallet({ message, children }: { message: string; children: (wallet: ConnectedWallet) => ReactNode }) {
  const { wallet, connect, connecting } = useWallet();

  if (wallet) {
    return <>{children(wallet)}</>;
  }

  return (
    <div className="surface flex flex-col items-center px-6 py-9 text-center">
      <span className="icon-brand flex size-12 items-center justify-center rounded-[13px]">
        <WalletIcon className="size-6" strokeWidth={1.8} />
      </span>
      <h2 className="mt-4 text-lg font-semibold tracking-tight text-white">Connect your wallet</h2>
      <p className="mt-1 max-w-md text-sm text-base-content/55">{message}</p>
      {/* the same glowing button as at the bottom of the sidebar, a little larger */}
      <button className="btn btn-primary mt-5 h-auto gap-2.5 px-5 py-[13px] text-[15px] font-semibold shadow-[0_0_28px_rgb(34_211_238/0.35)]" onClick={connect} disabled={connecting}>
        {connecting ? <span className="loading loading-spinner loading-sm" /> : <WalletIcon className="size-5" />}
        {connecting ? "Connecting…" : "Connect wallet"}
      </button>
    </div>
  );
}
