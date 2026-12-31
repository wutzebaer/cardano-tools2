"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** What a person does on a page and a script that only loads it does not. Scrolling is left out: scripts scroll to load a whole page. */
const SIGNS = ["pointerdown", "pointermove", "keydown", "touchstart", "wheel"] as const;

// for the whole visit: who moved the mouse on one page is a person on the next one too
let person = false;
let where = "/";

function report(by: "load" | "person" | "both") {
  try {
    navigator.sendBeacon("/api/stats", new Blob([JSON.stringify({ path: where, by })], { type: "application/json" }));
  } catch {
    // a count is not worth an error
  }
}

/**
 * Tells the site that a page was opened, for the operator's count of visitors. Sets no cookie and stores nothing.
 *
 * Most of what opens a page is a script that runs a browser, and it would be counted as a visitor. So a page is first
 * reported as loaded only, and as opened by a person once somebody touches it or moves the mouse over it.
 */
export default function VisitBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    where = pathname;
    report(person ? "both" : "load");
  }, [pathname]);

  useEffect(() => {
    if (person) return;
    const stop = () => SIGNS.forEach((sign) => window.removeEventListener(sign, seen, true));
    function seen(event: Event) {
      // not an event a script made up, and not a browser that says it is driven by one
      if (!event.isTrusted || navigator.webdriver) return;
      person = true;
      stop();
      report("person");
    }
    SIGNS.forEach((sign) => window.addEventListener(sign, seen, { capture: true, passive: true }));
    return stop;
  }, []);

  return null;
}
