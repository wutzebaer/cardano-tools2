import { pushgatewayMetrics } from "../../alerts/pushgateway";
import { bannerText, rebuildOf, syncStatus } from "../../sync/syncStatus";

/** Prometheus of the pool, which scrapes db-sync. Only reachable inside the server. */
const PROMETHEUS_URL = (process.env.PROMETHEUS_URL || "http://prometheus:9090").replace(/\/$/, "");
const CACHE_MS = 60_000;

export const dynamic = "force-dynamic";

/** The value of an instant query, null when Prometheus has none or cannot be reached. */
async function query(expression: string): Promise<number | null> {
  try {
    const response = await fetch(`${PROMETHEUS_URL}/api/v1/query?query=${encodeURIComponent(expression)}`, { cache: "no-store", signal: AbortSignal.timeout(5_000) });
    if (!response.ok) return null;
    const body = (await response.json()) as { data?: { result?: { value?: [number, string] }[] } };
    const value = Number(body.data?.result?.[0]?.value?.[1]);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

let cached: { at: number; body: { text: string | null } } | null = null;

/** Whether the chain data is current, for the banner on every page. Asked by each visitor, so it is cached for a minute. */
export async function GET() {
  if (!cached || Date.now() - cached.at > CACHE_MS) {
    const [dbSlot, slotsPerSecond, metrics] = await Promise.all([
      query("max(cardano_db_sync_db_slot_height)"),
      query("max(deriv(cardano_db_sync_db_slot_height[1h]))"),
      pushgatewayMetrics(),
    ]);
    const now = Math.floor(Date.now() / 1000);
    cached = { at: Date.now(), body: { text: bannerText(syncStatus(rebuildOf(metrics), dbSlot, slotsPerSecond, now), now) } };
  }
  return Response.json(cached.body, { headers: { "cache-control": "no-store" } });
}
