"use client";

import { formatNumber, formatTokenAmount } from "@cardano/format";
import { useBrowserFormat } from "@components/useBrowserFormat";

/** A number in the reader's own language, for a page that is rendered on the server. */
export function LocalNumber({ value }: { value: number }) {
  useBrowserFormat();
  return formatNumber(value);
}

/** An amount of a token in the reader's own language, for a page that is rendered on the server. */
export function LocalTokenAmount({ value, decimals }: { value: number; decimals?: number }) {
  useBrowserFormat();
  return formatTokenAmount(value, decimals);
}
