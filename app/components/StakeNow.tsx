"use client";

import { useBrowserFormat } from "@components/useBrowserFormat";
import { POOL_ID, POOL_TICKER } from "@cardano/pool";
import { delegateToPool } from "@cardano/transaction";
import { formatAda } from "@cardano/format";
import { enableWallet, getSelectedWallet, SelectionMode } from "@cardano/wallet";
import { EpochMini } from "@components/EpochProgress";
import { ApplicationContext } from "@components/StateProvider";
import { useStakeInfo, watchDelegation } from "@components/useStakeInfo";
import { CheckBadgeIcon } from "@heroicons/react/24/solid";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useContext } from "react";

/** Delegates the connected wallet to the Cardano Tools pool. */
export function useStakeNow() {
  const context = useContext(ApplicationContext);

  return useCallback(async () => {
    const walletInfo = await getSelectedWallet(SelectionMode.ForceSelectIfNone);
    context.setState({ walletInfo: walletInfo });
    const txHash = await delegateToPool(await enableWallet(walletInfo), POOL_ID);
    // the delegate box turns into the thank-you once the delegation is on-chain, without a reload
    watchDelegation(txHash);
    return txHash;
  }, [context]);
}

const StakeNow = () => {
  useBrowserFormat();
  const stake = useStakeNow();
  const { info, delegatedHere, pending } = useStakeInfo();

  // a wallet that already stakes with the pool is thanked instead of asked again
  if (delegatedHere) {
    return (
      <Link href="/pool" className="surface flex items-center gap-3 p-4 transition-colors hover:border-line-strong">
        <Image className="rounded-full" src="/images/cardano-tools-pool.png" alt="" width={36} height={36} />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-success">
            <CheckBadgeIcon className="size-4 shrink-0" />
            Thank you!
          </p>
          <p className="text-xs text-base-content/55">{info?.poolHash === POOL_ID && info.poolRewards ? `${formatAda(info.poolRewards)} earned with [${POOL_TICKER}]` : `You stake with [${POOL_TICKER}]`}</p>
        </div>
      </Link>
    );
  }

  return (
    <div className="surface flex flex-col gap-3 p-4">
      <div className="flex items-center gap-3">
        <Image className="rounded-full" src="/images/cardano-tools-pool.png" alt="" width={36} height={36} />
        <div className="min-w-0">
          <p className="text-sm font-semibold">Stake with [{POOL_TICKER}]</p>
          <p className="text-xs text-base-content/55">0 % margin · keeps the tools free</p>
        </div>
      </div>
      <EpochMini />
      {pending ? (
        <p className="flex items-center gap-2 text-xs text-base-content/55">
          <span className="loading loading-spinner loading-xs" />
          Delegation submitted, waiting for confirmation
        </p>
      ) : (
        <button className="btn btn-sm w-full border-line bg-base-300 font-semibold text-white hover:border-line-strong" onClick={stake}>
          Delegate
        </button>
      )}
    </div>
  );
};

export default StakeNow;
