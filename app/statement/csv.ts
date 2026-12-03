/** CSV as the wallet statement and the rewards report export it. Imported by the tests: no path aliases in here. */

type Cell = string | number | undefined | null;

const csvCell = (value: Cell) => {
  const text = value == null ? "" : String(value);
  return /[",\n;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** Rows as the text of a CSV file, the header being the first of them. */
export const csvText = (rows: Cell[][]) => rows.map((row) => row.map(csvCell).join(",")).join("\r\n");

/** Lovelace as ADA with all six decimals and no separators, which is what spreadsheet apps read as a number. */
export const csvAda = (lovelace: number) => (lovelace / 1_000_000).toFixed(6);
