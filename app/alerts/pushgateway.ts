import { internalFetch } from "../sync/internalFetch";

/** The Pushgateway of the pool, where the leaderlog job leaves its numbers. Only reachable inside the server. */
const PUSHGATEWAY_URL = (process.env.PUSHGATEWAY_URL || "http://prometheus-pushgateway:9091").replace(/\/$/, "");

/** All metrics of the Pushgateway as text, null when it cannot be reached. */
export async function fetchPushgatewayMetrics(timeoutMs = 20_000): Promise<string | null> {
  try {
    const response = await internalFetch(`${PUSHGATEWAY_URL}/metrics`, timeoutMs);
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  }
}

/** All metrics of the Pushgateway as text, empty when it cannot be reached. */
export async function pushgatewayMetrics(): Promise<string> {
  return (await fetchPushgatewayMetrics()) ?? "";
}
