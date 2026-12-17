/** How amounts, numbers and ids are written on the site. Imported by the tests: no path aliases in here. */

export const LOVELACE_PER_ADA = 1_000_000;

/**
 * The language numbers and amounts are written in. English wherever the reader's language is not known: on the
 * server, in the tests, and in the browser while it takes over what the server rendered. A component that shows
 * numbers calls useBrowserFormat, which sets the browser's own language from then on (undefined stands for it).
 */
let locale: string | undefined = "en-US";

export function setFormatLocale(next: string | undefined) {
  locale = next;
}

/** For what is formatted in place with toLocaleString or Intl. */
export const formatLocale = () => locale;

/** What stands between the whole and the fraction of a number: a point or a comma. */
export const decimalSeparator = () => Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === "decimal")?.value ?? ".";

/** A number in few characters: 999, 574.2K, 1.2M */
export const formatCompact = (value: number) => Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(value);

const SHORT_UNITS = ["", "K", "M", "B", "T"];

/** A large number with the same letters in every language and always two decimals: 540.75K, 120.00M, 1.44B. Below a thousand as it is: 999 */
export function formatShort(value: number) {
  let unit = 0;
  let scaled = Math.abs(value);
  // 999,999 is 1.00M, not 1,000.00K
  while (unit < SHORT_UNITS.length - 1 && Math.round(scaled * 100) / 100 >= 1000) {
    scaled /= 1000;
    unit++;
  }
  if (unit === 0) return value.toLocaleString(locale, { maximumFractionDigits: 2 });
  return `${value < 0 ? "-" : ""}${scaled.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${SHORT_UNITS[unit]}`;
}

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
      ? Math.round(ada).toLocaleString(locale)
      : ada.toLocaleString(locale, { minimumFractionDigits: minDigits, maximumFractionDigits: maxDigits });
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

/**
 * What a field for an amount of a token holds, in the smallest unit the chain counts in. Exact, as text: token amounts
 * can be larger than a number keeps apart. Null for anything that is no positive amount with at most `decimals` decimals.
 */
export function parseUnits(text: string, decimals: number) {
  const match = text.trim().match(/^(\d*)(?:\.(\d*))?$/);
  if (!match || (!match[1] && !match[2])) return null;
  const fraction = (match[2] ?? "").replace(/0+$/, "");
  if (fraction.length > decimals) return null;
  const units = BigInt(`${match[1]}${fraction.padEnd(decimals, "0")}` || "0");
  return units > 0n ? units : null;
}

/** An amount of a token in full, the way a field takes it: with a point and without groups of digits. */
export function unitsText(units: bigint, decimals: number) {
  const digits = units.toString().padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = decimals > 0 ? digits.slice(-decimals).replace(/0+$/, "") : "";
  return fraction ? `${whole}.${fraction}` : whole;
}

/** The same amount to be read, as exact, written like every other number on the page: 37,362.44 */
export const formatUnits = (units: bigint, decimals: number) =>
  Intl.NumberFormat(locale, { maximumFractionDigits: decimals }).format(unitsText(units, decimals) as Intl.StringNumericLiteral);

/** A moment in the reader's own time zone and way of writing dates. */
export const formatLocalTime = (time: Date | string) => new Date(time).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

export function formatNumber(value?: number) {
  const numberFormat = Intl.NumberFormat(locale, {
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
  return Intl.NumberFormat(locale, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(amount);
}

/** An amount of money in its currency, in whole units from a hundred on unless `exact` asks for the cents. */
export function formatMoney(value: number, currency: string, exact = false) {
  return Intl.NumberFormat(locale, { style: "currency", currency, ...(exact || Math.abs(value) < 100 ? {} : { maximumFractionDigits: 0 }) }).format(value);
}
