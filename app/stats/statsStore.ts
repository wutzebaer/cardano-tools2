import { createHash, randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
// with its extension, so that the tests can load this module with plain Node
import { isTxHash } from "../cardano/validation.ts";

/**
 * Counts what happens on the site for its operator: visitors per day, pages opened, transactions sent. No cookie and
 * no outside service. Visitors and pages opened are those of people: a page counts once somebody touched it or moved
 * the mouse over it. What only loads a page, as the scripts of crawlers do, is counted apart as a load. A visitor is told apart by a hash of address and browser with a key that is thrown away at
 * the end of the day, so nobody is recognised the day after and the address itself is never kept.
 */
interface Stats {
  /** The day (UTC) the visitors below belong to */
  day: string;
  salt: string;
  /** Hashes of today's visitors, kept so that a restart does not count them twice */
  seen: string[];
  /** Visitors ever counted: a new one each time a hash is new for its day */
  visitors: number;
  /** Pages opened by a person, by the first part of their path */
  views: Record<string, number>;
  /** Pages loaded by anything that runs their script, people and scripts alike; counted since the two are told apart */
  loads?: Record<string, number>;
  /** Transactions sent from the site, by `kind|page` */
  transactions: Record<string, number>;
  /** Calls of the tools of the MCP server, by tool */
  mcpCalls?: Record<string, number>;
  /** The last transactions counted, so that one reported twice counts once */
  recent: string[];
}

// ALERTS_DIR is the data directory of the server: the alert bot keeps its files there and the counts live next to them
const FILE = path.join(process.env.ALERTS_DIR || "/data", "stats.json");
const MAX_SEEN = 200_000;
const MAX_RECENT = 500;

/** The pages a view is counted for; anything else is "other", so that made-up paths cannot grow the list. */
const PAGES = ["home", "browse", "burn", "check", "close", "drop", "koios", "legal", "mint", "my", "pool", "rewards", "statement", "submit", "tax", "tidy", "timelock", "votes", "mcp", "retired-pools", "treasury"];
const KINDS = ["mint", "burn", "drop-create", "drop-buy", "drop-burn", "delegation", "withdrawal", "vote", "send"];

const today = () => new Date().toISOString().slice(0, 10);
const fresh = (): Stats => ({ day: today(), salt: randomBytes(16).toString("hex"), seen: [], visitors: 0, views: {}, transactions: {}, recent: [] });

// the routes of the site are built apart, the counts have to be the same object for all of them
const shared = globalThis as { cardanoToolsStats?: Promise<Stats>; cardanoToolsStatsSave?: ReturnType<typeof setTimeout> };

function load(): Promise<Stats> {
  shared.cardanoToolsStats ??= fs
    .readFile(FILE, "utf8")
    .then((text) => ({ ...fresh(), ...(JSON.parse(text) as Partial<Stats>) }))
    .catch(() => fresh());
  return shared.cardanoToolsStats;
}

function save(stats: Stats) {
  if (shared.cardanoToolsStatsSave) return;
  shared.cardanoToolsStatsSave = setTimeout(() => {
    shared.cardanoToolsStatsSave = undefined;
    // a count that cannot be written is still counted until the next restart
    fs.writeFile(FILE, JSON.stringify(stats)).catch(() => undefined);
  }, 5_000);
}

/** A new day forgets who was there the day before, key included. */
function current(stats: Stats) {
  if (stats.day !== today()) {
    stats.day = today();
    stats.salt = randomBytes(16).toString("hex");
    stats.seen = [];
  }
  return stats;
}

export const pageOf = (pathname: string) => {
  const first = pathname.split("/")[1] || "home";
  return PAGES.includes(first) ? first : "other";
};

/** A browser loaded a page and ran its script. That alone is no visitor: most of these are scripts. */
export async function countLoad(pathname: string) {
  const stats = current(await load());
  const page = pageOf(pathname);
  stats.loads ??= {};
  stats.loads[page] = (stats.loads[page] ?? 0) + 1;
  save(stats);
}

/** A person opened a page. */
export async function countView(pathname: string, address: string, browser: string) {
  const stats = current(await load());
  const page = pageOf(pathname);
  stats.views[page] = (stats.views[page] ?? 0) + 1;
  const visitor = createHash("sha256").update(`${stats.salt}|${address}|${browser}`).digest("hex").slice(0, 16);
  if (!stats.seen.includes(visitor) && stats.seen.length < MAX_SEEN) {
    stats.seen.push(visitor);
    stats.visitors++;
  }
  save(stats);
}

export async function countTransaction(kind: string, pathname: string, txHash: string) {
  if (!KINDS.includes(kind) || !isTxHash(txHash)) return;
  const stats = current(await load());
  if (stats.recent.includes(txHash)) return;
  stats.recent = [...stats.recent, txHash].slice(-MAX_RECENT);
  const key = `${kind}|${pageOf(pathname)}`;
  stats.transactions[key] = (stats.transactions[key] ?? 0) + 1;
  // the hash is public on chain; in the log it tells the operator what was made with the site
  console.log(`stats: ${kind} on /${pageOf(pathname)} ${txHash}`);
  save(stats);
}

/** An AI agent called a tool of the MCP server. Only the name of the tool is counted, not what it asked. */
export async function countMcpCall(tool: string) {
  const stats = current(await load());
  stats.mcpCalls ??= {};
  stats.mcpCalls[tool] = (stats.mcpCalls[tool] ?? 0) + 1;
  save(stats);
}

/** The counts in the text format Prometheus reads. */
export async function metricsText() {
  const stats = current(await load());
  const lines = [
    "# HELP cardano_tools_visitors_total Visitors counted, one per browser and day",
    "# TYPE cardano_tools_visitors_total counter",
    `cardano_tools_visitors_total ${stats.visitors}`,
    "# HELP cardano_tools_visitors_today Visitors of the current day (UTC)",
    "# TYPE cardano_tools_visitors_today gauge",
    `cardano_tools_visitors_today ${stats.seen.length}`,
    "# HELP cardano_tools_page_views_total Pages opened by a person",
    "# TYPE cardano_tools_page_views_total counter",
    ...PAGES.concat("other").map((page) => `cardano_tools_page_views_total{page="${page}"} ${stats.views[page] ?? 0}`),
    "# HELP cardano_tools_page_loads_total Pages loaded by people and scripts alike; what exceeds the views are scripts",
    "# TYPE cardano_tools_page_loads_total counter",
    ...PAGES.concat("other").map((page) => `cardano_tools_page_loads_total{page="${page}"} ${stats.loads?.[page] ?? 0}`),
    "# HELP cardano_tools_transactions_total Transactions sent from the site",
    "# TYPE cardano_tools_transactions_total counter",
    // every kind is there from the start, so that the first one of its kind shows as an increase
    ...KINDS.map((kind) => `cardano_tools_transactions_total{kind="${kind}"} ${Object.entries(stats.transactions).reduce((sum, [key, count]) => (key.startsWith(`${kind}|`) ? sum + count : sum), 0)}`),
    "# HELP cardano_tools_transactions_by_page_total Transactions sent from the site, by the page they were sent from",
    "# TYPE cardano_tools_transactions_by_page_total counter",
    ...Object.entries(stats.transactions).map(([key, count]) => `cardano_tools_transactions_by_page_total{kind="${key.split("|")[0]}",page="${key.split("|")[1]}"} ${count}`),
  ];
  return `${lines.join("\n")}\n`;
}
