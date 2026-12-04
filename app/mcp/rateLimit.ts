/**
 * A plain limit of requests per IP address for the MCP server, kept in memory: enough to stop one client from
 * hogging the chain data, nothing an agent in normal use runs into. Server only.
 */

const WINDOW_MS = 60_000;
export const REQUESTS_PER_MINUTE = 60;
const MAX_TRACKED = 50_000;

// the routes of the site are built apart, the counts have to be the same object for all of them
const shared = globalThis as { mcpRequests?: Map<string, { start: number; count: number }> };

/** Counts a request; false when the address has used up its requests of the current minute. */
export function allowRequest(ip: string, now = Date.now()) {
  shared.mcpRequests ??= new Map();
  const requests = shared.mcpRequests;
  const entry = requests.get(ip);
  if (!entry || now - entry.start >= WINDOW_MS) {
    if (requests.size >= MAX_TRACKED) {
      for (const [key, value] of requests) if (now - value.start >= WINDOW_MS) requests.delete(key);
      if (requests.size >= MAX_TRACKED) requests.clear();
    }
    requests.set(ip, { start: now, count: 1 });
    return true;
  }
  entry.count++;
  return entry.count <= REQUESTS_PER_MINUTE;
}
