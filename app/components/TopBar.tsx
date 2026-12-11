"use client";

import { TELEGRAM_URL } from "@cardano/pool";
import { getSelectedWallet, SelectionMode } from "@cardano/wallet";
import { EpochBar } from "@components/EpochProgress";
import { ApplicationContext } from "@components/StateProvider";
import { useContext } from "react";

/** The line above a page on a wide screen: the running epoch on the left, contact and the wallet on the right. */
export default function TopBar() {
  const { state, setState } = useContext(ApplicationContext);
  // the connected wallet itself is shown in the sidebar, which also brings back the wallet of an earlier visit
  const connect = () => getSelectedWallet(SelectionMode.ForceSelection).then((walletInfo) => setState({ walletInfo }));
  return (
    <div className="mx-auto hidden w-full max-w-6xl items-center justify-between gap-4 px-12 pt-6 lg:flex print:hidden">
      <EpochBar />
      <div className="flex shrink-0 items-center gap-2">
        <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className="btn btn-sm border-line bg-base-200 font-semibold hover:border-line-strong">
          Contact
        </a>
        {state.walletInfo ? null : (
          <button className="btn btn-sm border-transparent bg-white font-semibold text-[#08090b] hover:bg-white/90" onClick={connect}>
            Connect wallet
          </button>
        )}
      </div>
    </div>
  );
}
