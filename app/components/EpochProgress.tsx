"use client";

import { currentEpoch, epochStartUnix, NETWORK } from "@cardano/network";
import { useEffect, useState } from "react";

interface Progress {
  epoch: number;
  /** 0 to 1 */
  share: number;
  hoursLeft: number;
}

function readProgress(): Progress {
  const now = Date.now() / 1000;
  const epoch = currentEpoch();
  const share = Math.min(Math.max((now - epochStartUnix(epoch)) / NETWORK.epochSeconds, 0), 1);
  return { epoch, share, hoursLeft: Math.max(Math.round(((1 - share) * NETWORK.epochSeconds) / 3600), 0) };
}

/** How far the running epoch is, read again every minute. Null until the page runs in the browser: the server's clock is not the reader's. */
export function useEpochProgress() {
  const [progress, setProgress] = useState<Progress | null>(null);
  useEffect(() => {
    const update = () => setProgress(readProgress());
    update();
    const timer = setInterval(update, 60_000);
    return () => clearInterval(timer);
  }, []);
  return progress;
}

const percent = (share: number) => `${Math.round(share * 100)} %`;
const left = (hours: number) => (hours >= 48 ? `${Math.round(hours / 24)} d left` : `${hours} h left`);

/** The 3 px line across the top of every page: the progress of the running epoch. */
export function EpochTopLine() {
  const progress = useEpochProgress();
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] bg-base-300 print:hidden" role="progressbar" aria-label="Progress of the running epoch" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress ? Math.round(progress.share * 100) : undefined}>
      <div className="bar-fill rounded-none transition-[width] duration-700" style={{ width: `${(progress?.share ?? 0) * 100}%` }} />
    </div>
  );
}

/** The epoch with its bar, for the line above a page. */
export function EpochBar() {
  const progress = useEpochProgress();
  return (
    <div className="flex min-w-0 items-center gap-3 text-[13px] text-base-content/55 tabular-nums">
      <span className="whitespace-nowrap">Epoch {progress?.epoch ?? "…"}</span>
      <span className="bar w-24 shrink-0 sm:w-32">
        <span className="bar-fill transition-[width] duration-700" style={{ width: `${(progress?.share ?? 0) * 100}%` }} />
      </span>
      <span className="truncate whitespace-nowrap">{progress ? `${percent(progress.share)} · ${left(progress.hoursLeft)}` : ""}</span>
    </div>
  );
}

/** The bar with a line below it, for the box of the pool in the sidebar. */
export function EpochMini() {
  const progress = useEpochProgress();
  return (
    <div className="flex flex-col gap-2">
      <span className="bar h-[5px]">
        <span className="bar-fill transition-[width] duration-700" style={{ width: `${(progress?.share ?? 0) * 100}%` }} />
      </span>
      <span className="text-xs text-base-content/55 tabular-nums">{progress ? `epoch ${progress.epoch} · ${percent(progress.share)}` : " "}</span>
    </div>
  );
}
