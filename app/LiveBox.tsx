import { getPoolCheck, getPoolLatestBlock, getPoolPerformance } from "@cardano/dbsync";
import { epochStartUnix, NETWORK } from "@cardano/network";
import { POOL_ID, POOL_TICKER } from "@cardano/pool";
import { LocalNumber } from "@components/LocalNumber";
import Link from "next/link";
import { connection } from "next/server";
import { ReactNode } from "react";

function Value({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 px-4 py-3">
      <span className="text-xs text-base-content/55">{label}</span>
      <span className="text-lg font-bold tracking-tight tabular-nums">{children}</span>
    </div>
  );
}

/** The box without its figures: shown while they load and when the API cannot tell them, so the place next to the headline is never empty. */
export function LiveBoxPlaceholder({ loading = false }: { loading?: boolean }) {
  return (
    <Link href="/pool" className="surface flex flex-col gap-4 p-6 transition-colors hover:border-line-strong">
      <h2 className="font-bold tracking-tight">Live from [{POOL_TICKER}]</h2>
      <div className="flex flex-col gap-1">
        <span className="text-xs text-base-content/55">Our last block</span>
        <span className="text-brand text-4xl leading-none">–</span>
        <span className="text-xs text-base-content/55">{loading ? "Loading the figures of the pool" : "The figures of the pool are not available right now"}</span>
        <div className="bar mt-3" aria-hidden />
      </div>
      <div className="-mx-2 grid grid-cols-2 divide-x divide-line border-t border-line [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:border-line">
        {["Margin", "Return", "Stake", "Delegators"].map((label) => (
          <Value key={label} label={label}>
            –
          </Value>
        ))}
      </div>
    </Link>
  );
}

/** The pool of the site as it is right now: its latest block on the bar of that block's epoch, and four figures. */
export default async function LiveBox() {
  // asked for with each visit: a page rendered while the image is built has no API to ask and would keep an empty box until it is rendered anew
  await connection();
  const [block, check, performance] = await Promise.all([getPoolLatestBlock(POOL_ID), getPoolCheck(POOL_ID), getPoolPerformance(POOL_ID)]);
  if (!block && !check) return <LiveBoxPlaceholder />;

  const share = block ? Math.min(Math.max((block.unixTime - epochStartUnix(block.epoch)) / NETWORK.epochSeconds, 0), 1) : 0;
  const when = block ? new Date(block.unixTime * 1000).toLocaleString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

  return (
    <Link href="/pool" className="surface flex flex-col gap-4 p-6 transition-colors hover:border-line-strong">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-bold tracking-tight">Live from [{POOL_TICKER}]</h2>
        {block ? <span className="text-xs text-base-content/55 tabular-nums">epoch {block.epoch}</span> : null}
      </div>
      {block ? (
        <div className="flex flex-col gap-1">
          {/* "our": next to "Live" a plain "Last block" reads as the tip of the chain, and its date as a display that hangs */}
          <span className="text-xs text-base-content/55">Our last block</span>
          <span className="text-brand text-4xl leading-none">
            <LocalNumber value={block.blockNo} />
          </span>
          <span className="text-xs text-base-content/55 tabular-nums">
            {when} UTC · {Math.round(share * 100)} % into the epoch
          </span>
          {/* where in its epoch the block came */}
          <div className="bar mt-3" role="img" aria-label={`The block came ${Math.round(share * 100)} % into epoch ${block.epoch}`}>
            <span className="bar-fill" style={{ width: `${share * 100}%` }} />
            <span className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-white shadow-[0_0_12px_rgb(34_211_238/0.8)]" style={{ left: `${share * 100}%` }} />
          </div>
        </div>
      ) : null}
      {check ? (
        <div className="-mx-2 grid grid-cols-2 divide-x divide-line border-t border-line [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:border-line">
          <Value label="Margin">{Number((check.margin * 100).toFixed(2))} %</Value>
          <Value label="Return">{performance?.roa != null ? `${performance.roa.toFixed(2)} % / yr` : "–"}</Value>
          <Value label="Stake">
            <LocalNumber value={Math.round(check.activeStake / 1_000_000)} /> ₳
          </Value>
          <Value label="Delegators">
            <LocalNumber value={check.delegators} />
          </Value>
        </div>
      ) : null}
    </Link>
  );
}
