"use client";

import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { useEffect, useState } from "react";

const CHECK_EVERY_MS = 5 * 60_000;

/** A note above every page while the chain data of the site is being rebuilt or lags behind the chain. */
export default function SyncBanner() {
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const check = () =>
      fetch("/api/sync-status")
        .then((response) => (response.ok ? response.json() : null))
        .then((body: { text?: string | null } | null) => {
          if (active) setText(body?.text ?? null);
        })
        .catch(() => undefined);
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  if (!text) return null;
  return (
    <div role="status" className="flex items-start gap-2 border-b border-warning/40 bg-warning/10 px-4 py-2.5 text-sm text-warning sm:px-8 lg:px-12 print:hidden">
      <ExclamationTriangleIcon className="mt-0.5 size-4 shrink-0" />
      <p>{text}</p>
    </div>
  );
}
