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
    // kept low, so that the menu above it has room on a small screen: one row, and the epoch as a thin bar below
    <div className="surface flex flex-col gap-2.5 p-3">
      <div className="flex items-center gap-2">
        <Image className="shrink-0 rounded-full" src="/images/cardano-tools-pool.png" alt="" width={26} height={26} />
        <div className="min-w-0 flex-1">
          <p className="whitespace-nowrap text-[13px] font-semibold leading-4">Stake with [{POOL_TICKER}]</p>
          <p className="truncate text-[11px] text-base-content/55">0 % margin</p>
        </div>
        {/* at the top right, its middle on the middle of the title line: 24 px on a line of 16 px */}
        {pending ? null : (
          <button className="btn btn-xs -mt-1 shrink-0 self-start border-line bg-base-300 px-2 text-[11px] font-semibold text-white hover:border-line-strong" onClick={stake}>
            Delegate
          </button>
        )}
      </div>
      {pending ? (
        <p className="flex items-center gap-2 text-xs text-base-content/55">
          <span className="loading loading-spinner loading-xs" />
          Delegation submitted, waiting for confirmation
        </p>
      ) : (
        <EpochMini />
      )}
    </div>
  );
};

export default StakeNow;
