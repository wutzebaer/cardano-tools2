"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** The checkbox that holds the sidebar open on a phone. */
const DRAWER_ID = "my-drawer-2";

const close = () => {
  const toggle = document.getElementById(DRAWER_ID);
  if (toggle instanceof HTMLInputElement) toggle.checked = false;
};

/**
 * Closes the sidebar of a phone once it has done its job: when the page changes, and when a link or a button in it is
 * tapped, the entry of the page that is already open included. On a wide screen the sidebar always stands and nothing happens.
 */
export default function DrawerCloser() {
  const pathname = usePathname();

  useEffect(close, [pathname]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(".drawer-side")?.contains(target) && target.closest("a, button")) close();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return null;
}
