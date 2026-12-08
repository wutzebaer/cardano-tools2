import { ChevronDownIcon, ChevronUpIcon } from "@heroicons/react/20/solid";
import Link from "next/link";
import { ReactNode } from "react";

export type Dir = "asc" | "desc";

/** The order a table is shown in, read from ?sort= and ?dir= of the page */
export interface Sorting<K extends string> {
  key: K;
  dir: Dir;
}

/** Reads the order from the search parameters: an unknown column falls back to the first one, in its own direction */
export function readSorting<K extends string>(params: { sort?: string; dir?: string }, columns: Record<K, Dir>): Sorting<K> {
  const keys = Object.keys(columns) as K[];
  const key = keys.includes(params.sort as K) ? (params.sort as K) : keys[0];
  const dir = params.dir === "asc" || params.dir === "desc" ? params.dir : columns[key];
  return { key, dir };
}

/** Sorts a copy of the rows by the value of each, nulls last in either direction */
export function sortRows<T>(rows: T[], dir: Dir, value: (row: T) => string | number | null) {
  const factor = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
    return (typeof x === "string" && typeof y === "string" ? x.localeCompare(y) : Number(x) - Number(y)) * factor;
  });
}

/** A column header that sorts by its column; on the column already sorted by, it turns the order around */
export function SortHeader<K extends string>({
  column,
  sorting,
  columns,
  href,
  align = "left",
  children,
}: {
  column: K;
  sorting: Sorting<K>;
  columns: Record<K, Dir>;
  href: (sort: K, dir: Dir) => string;
  align?: "left" | "right";
  children: ReactNode;
}) {
  const active = sorting.key === column;
  const dir = active ? (sorting.dir === "asc" ? "desc" : "asc") : columns[column];
  const Icon = sorting.dir === "asc" ? ChevronUpIcon : ChevronDownIcon;
  return (
    <th className={align === "right" ? "text-right" : undefined} aria-sort={active ? (sorting.dir === "asc" ? "ascending" : "descending") : undefined}>
      <Link href={href(column, dir)} scroll={false} className={`inline-flex items-center gap-1 hover:text-primary ${active ? "text-base-content" : ""}`}>
        {children}
        {active ? <Icon className="h-3.5 w-3.5" /> : null}
      </Link>
    </th>
  );
}
