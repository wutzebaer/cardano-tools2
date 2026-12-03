import { fetchPushgatewayMetrics } from "@/app/alerts/pushgateway";
import { internalFetch } from "@/app/sync/internalFetch";
import { bannerText, rebuildOf, syncStatus } from "@/app/sync/syncStatus";

/** Prometheus of the pool, which scrapes db-sync. Only reachable inside the server. */
const PROMETHEUS_URL = (process.env.PROMETHEUS_URL || "http://prometheus:9090").replace(/\/$/, "");
const CACHE_MS = 60_000;
/** After a failed look the next one comes sooner */
const RETRY_MS = 10_000;
const TIMEOUT_MS = 20_000;

export const dynamic = "force-dynamic";

/** The value of an instant query, null when Prometheus has none, undefined when it could not be asked. */
async function query(expression: string): Promise<number | null | undefined> {
  try {
    const response = await internalFetch(`${PROMETHEUS_URL}/api/v1/query?query=${encodeURIComponent(expression)}`, TIMEOUT_MS);
    if (!response.ok) return undefined;
    const body = (await response.json()) as { data?: { result?: { value?: [number, string] }[] } };
    const value = Number(body.data?.result?.[0]?.value?.[1]);
    return Number.isFinite(value) ? value : null;
  } catch {
    return undefined;
  }
}

type Body = { text: string | null };

let cached: { at: number; body: Body } | null = null;
let running: Promise<void> | null = null;
let failing = false;

/**
 * Looks at db-sync once. An answer that could not be fetched is not "nothing to report": the last known text stays
 * and the next look comes soon, otherwise the banner would vanish whenever Prometheus cannot be asked.
 */
async function refresh() {
  const [dbSlot, slotsPerSecond, metrics] = await Promise.all([
    query("max(cardano_db_sync_db_slot_height)"),
    // a short window: a longer one spans the restart of the series after a rebuild and yields absurd speeds
    query("max(deriv(cardano_db_sync_db_slot_height[15m]))"),
    fetchPushgatewayMetrics(TIMEOUT_MS),
  ]);
  if (dbSlot === undefined || metrics == null) {
    if (!failing) console.warn(`[sync-status] could not ask ${dbSlot === undefined ? "Prometheus" : "the Pushgateway"}, keeping the last answer`);
    failing = true;
    cached = { at: Date.now() - CACHE_MS + RETRY_MS, body: cached?.body ?? { text: null } };
    return;
  }
  failing = false;
  const now = Math.floor(Date.now() / 1000);
  cached = { at: Date.now(), body: { text: bannerText(syncStatus(rebuildOf(metrics), dbSlot, slotsPerSecond ?? null, now), now) } };
}

/**
 * Whether the chain data is current, for the banner on every page. Asked by each visitor, so the answer is kept for
 * a minute; when it is older the visitor still gets it at once and it is renewed behind their back.
 */
export async function GET() {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    running ??= refresh().finally(() => {
      running = null;
    });
    if (!cached) await running;
  }
  return Response.json(cached?.body ?? { text: null }, { headers: { "cache-control": "no-store" } });
}
