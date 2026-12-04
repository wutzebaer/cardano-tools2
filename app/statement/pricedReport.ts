import { formatMoney } from "@cardano/format";
import { answered } from "@cardano/answer";
import { useEffect, useRef, useState } from "react";
import { Currency, loadPrices, PricePoint } from "./loadStatement";

/** What the wallet statement and the rewards report share: both list rows of a wallet with their value in a currency. */

export function formatFiat(value: number | undefined, currency: Currency) {
  return value == null ? "" : formatMoney(value, currency, true);
}

export function downloadCsv(filename: string, content: string) {
  // the BOM makes spreadsheet apps read the file as UTF-8
  const url = URL.createObjectURL(new Blob(["﻿", content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** The currency of a report and the prices loaded so far, each currency once. */
export function usePrices() {
  const [currency, setCurrency] = useState<Currency>("EUR");
  const [prices, setPrices] = useState<Partial<Record<Currency, PricePoint[]>>>({});
  const [priceError, setPriceError] = useState("");

  const ensurePrices = async (wanted: Currency) => {
    if (prices[wanted]) return;
    try {
      const loaded = await answered(loadPrices(wanted));
      setPrices((current) => ({ ...current, [wanted]: loaded }));
      setPriceError("");
    } catch (error) {
      // the rows themselves are still useful without fiat values
      setPriceError(error instanceof Error ? error.message : String(error));
    }
  };

  return { currency, setCurrency, prices, priceError, ensurePrices };
}

/** Calls `load` once, as soon as `ready` is true: a report that has what it needs comes without a click. */
export function useLoadOnce(ready: boolean, load: () => unknown) {
  const done = useRef(false);
  // the load of the latest render, without making it a reason to run again
  const latest = useRef(load);
  useEffect(() => {
    latest.current = load;
  });
  useEffect(() => {
    if (done.current || !ready) return;
    done.current = true;
    void latest.current();
  }, [ready]);
}
