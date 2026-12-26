import { CheckCircleIcon, ChevronDownIcon, MinusCircleIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { ReactNode } from "react";

/** done: green, open: something to do, optional and unknown: grey. */
export type RowState = "done" | "open" | "optional" | "unknown";

/**
 * A line of a checklist: its state as an icon, a title and what it means. With steps it folds: closed, the list shows
 * every provider at a glance, and the creator opens the one to register with.
 */
export default function Row({ state, title, children, steps }: { state: RowState; title: string; children: ReactNode; steps?: ReactNode }) {
  const icon =
    state === "done" ? (
      <CheckCircleIcon className="size-6 shrink-0 text-success" />
    ) : state === "open" ? (
      <XCircleIcon className="size-6 shrink-0 text-warning" />
    ) : (
      <MinusCircleIcon className="size-6 shrink-0 text-base-content/40" />
    );
  const text = (
    <div className="min-w-0 flex-1">
      <p className="font-medium text-white">{title}</p>
      <div className="text-sm text-base-content/65">{children}</div>
    </div>
  );
  if (!steps) {
    return (
      <div className="flex gap-3 border-t border-line py-3 first:border-t-0">
        {icon}
        {text}
      </div>
    );
  }
  return (
    <details className="group border-t border-line first:border-t-0">
      <summary className="flex cursor-pointer list-none gap-3 py-3 [&::-webkit-details-marker]:hidden">
        {icon}
        {text}
        <span className="flex shrink-0 items-start gap-1 pt-0.5 text-xs font-medium text-primary">
          <span className="group-open:hidden">Show steps</span>
          <span className="hidden group-open:inline">Hide</span>
          <ChevronDownIcon className="size-4 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="mb-4 flex flex-col gap-4 rounded-field border border-line bg-base-300/40 p-4 sm:ml-9">{steps}</div>
    </details>
  );
}
