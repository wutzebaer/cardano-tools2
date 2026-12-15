/** Pure helpers for the wallet statement: running balance, price lookup and CSV. */
// with its extension, so that the tests can load this module with plain Node
import { csvAda, csvText } from "./csv.ts";

export interface StatementInput {
  timestamp: string;
  epoch: number;
  txHash?: string | null;
  change: number;
  operations: string[];
  /** The message sent along with the transaction, its lines separated by line breaks */
  message?: string | null;
}

export interface StatementLine extends StatementInput {
  /** Balance in lovelace after this row */
  balance: number;
  /** Price of one ADA at the time, if known */
  price?: number;
  /** Value of the change at the time */
  fiat?: number;
}

/** Price valid at `unixSeconds`: the latest price point at or before it. `prices` is ascending. */
export function priceAt(prices: [number, number][], unixSeconds: number) {
  let low = 0;
  let high = prices.length - 1;
  let found: number | undefined;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (prices[mid][0] <= unixSeconds) {
      found = prices[mid][1];
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}

/** Adds running balance and fiat values. `rows` are oldest first, the result is newest first. */
export function statementLines(rows: StatementInput[], prices: [number, number][]): StatementLine[] {
  let balance = 0;
  const lines = rows.map((row) => {
    balance += row.change;
    const price = priceAt(prices, Date.parse(row.timestamp) / 1000);
    return { ...row, balance, price, fiat: price == null ? undefined : (price * row.change) / 1_000_000 };
  });
  return lines.reverse();
}

export function statementCsv(lines: StatementLine[], currency: string) {
  const header = ["Timestamp", "Epoch", "TxHash", "Change ADA", `Price ${currency}`, `Change ${currency}`, "Balance ADA", "Operations", "Message"];
  const rows = lines.map((line) => [
    line.timestamp,
    line.epoch,
    line.txHash,
    csvAda(line.change),
    line.price?.toFixed(6),
    line.fiat?.toFixed(2),
    csvAda(line.balance),
    line.operations.join(" "),
    // one line per row: a line break inside a cell is more than many spreadsheet imports take
    line.message?.replace(/\s*\n\s*/g, " "),
  ]);
  return csvText([header, ...rows]);
}
