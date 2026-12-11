"use client";

import { formatNumber, formatShort, formatTokenAmount } from "@cardano/format";
import { useBrowserFormat } from "@components/useBrowserFormat";

/** A number in the reader's own language, for a page that is rendered on the server. */
export function LocalNumber({ value }: { value: number }) {
  useBrowserFormat();
  return formatNumber(value);
}

/** A large number in few characters, 1.44B, with the exact number shown on hover. */
export function LocalShort({ value }: { value: number }) {
  useBrowserFormat();
  return <span title={formatNumber(value)}>{formatShort(value)}</span>;
}

/** An amount of a token in the reader's own language, for a page that is rendered on the server. */
export function LocalTokenAmount({ value, decimals }: { value: number; decimals?: number }) {
  useBrowserFormat();
  return formatTokenAmount(value, decimals);
}
