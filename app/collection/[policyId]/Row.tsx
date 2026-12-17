import { CheckCircleIcon, MinusCircleIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { ReactNode } from "react";

/** done: green, open: something to do, optional and unknown: grey. */
export type RowState = "done" | "open" | "optional" | "unknown";

/** A line of a checklist: its state as an icon, a title and what it means. */
export default function Row({ state, title, children }: { state: RowState; title: string; children: ReactNode }) {
  const icon =
    state === "done" ? (
      <CheckCircleIcon className="size-6 shrink-0 text-success" />
    ) : state === "open" ? (
      <XCircleIcon className="size-6 shrink-0 text-warning" />
    ) : (
      <MinusCircleIcon className="size-6 shrink-0 text-base-content/40" />
    );
  return (
    <div className="flex gap-3 border-t border-line py-3 first-of-type:border-t-0">
      {icon}
      <div className="min-w-0">
        <p className="font-medium text-white">{title}</p>
        <div className="text-sm text-base-content/65">{children}</div>
      </div>
    </div>
  );
}
