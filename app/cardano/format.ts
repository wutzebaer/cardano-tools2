/** How amounts, numbers and ids are written on the site. Imported by the tests: no path aliases in here. */

export const LOVELACE_PER_ADA = 1_000_000;

const COMPACT = Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/** A number in few characters: 999, 574.2K, 1.2M */
export const formatCompact = (value: number) => COMPACT.format(value);

export interface AdaFormat {
  /** Fewest and most decimals, none to two if not given */
  minDigits?: number;
  maxDigits?: number;
  /** Rounded to whole ADA: 737,208 */
  whole?: boolean;
  /** In few characters: 574.2K */
  compact?: boolean;
  /** What follows the number, a space and the ADA sign if not given */
  unit?: string;
}

/** Lovelace written as ADA. The one place that knows how; the texts of the site only choose how exact. */
export function formatLovelace(lovelace: number, { minDigits = 0, maxDigits = 2, whole = false, compact = false, unit = " ₳" }: AdaFormat = {}) {
  const ada = lovelace / LOVELACE_PER_ADA;
  const number = compact
    ? formatCompact(ada)
    : whole
      ? Math.round(ada).toLocaleString("en-US")
      : ada.toLocaleString("en-US", { minimumFractionDigits: minDigits, maximumFractionDigits: maxDigits });
  return `${number}${unit}`;
}

/** An amount as the pages show it: one or two decimals and a sign that stays on the line of its number. */
export function formatAda(value?: number) {
  return value == null ? "" : formatLovelace(value, { minDigits: 1, maxDigits: 2, unit: "\xa0₳" });
}

/** What a field for an amount of ADA holds, in lovelace. Zero for anything that is no positive number. */
export function adaToLovelace(ada: string) {
  const value = Number(ada);
  return ada.trim() !== "" && Number.isFinite(value) && value > 0 ? BigInt(Math.round(value * LOVELACE_PER_ADA)) : 0n;
}

/** A moment in the reader's own time zone and way of writing dates. */
export const formatLocalTime = (time: Date | string) => new Date(time).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function formatNumber(value?: number) {
  const numberFormat = Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  if (value == null) {
    return "";
  }
  return numberFormat.format(value);
}

export function shortenId(id: string, chars = 6) {
  return id.length > chars * 2 + 1 ? `${id.slice(0, chars)}…${id.slice(-chars)}` : id;
}

export function formatTokenAmount(value?: number, decimals = 0) {
  if (value == null) {
    return "";
  }
  const amount = decimals > 0 ? value / 10 ** decimals : value;
  return Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(amount);
}
