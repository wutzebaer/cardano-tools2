"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Tells the site that a page was opened, for the operator's count of visitors. Sets no cookie and stores nothing. */
export default function VisitBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    try {
      navigator.sendBeacon("/api/stats", new Blob([JSON.stringify({ path: pathname })], { type: "application/json" }));
    } catch {
      // a count is not worth an error
    }
  }, [pathname]);
  return null;
}
