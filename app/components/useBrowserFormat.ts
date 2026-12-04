"use client";

import { setFormatLocale } from "@cardano/format";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * Numbers, amounts and prices in the reader's own language: 1.705 € for a German browser, €1,705 for an English one.
 * The server knows no reader and writes English, so a component writes English as well while the browser takes over
 * what the server rendered, and its own language right after. Every component that formats a number calls this
 * first: the language is set for what it renders next.
 */
export function useBrowserFormat() {
  const inBrowser = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );
  setFormatLocale(inBrowser ? undefined : "en-US");
  return inBrowser;
}
