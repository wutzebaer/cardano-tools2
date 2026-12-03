import { resolve4 } from "node:dns/promises";

/**
 * GET to a service inside the server by its container name. The name is resolved here and not by fetch: fetch
 * looks names up on a handful of threads, and while another container is down every lookup for it blocks one of
 * them for seconds, so ours would wait in that queue until the timeout. Falls back to the name when it cannot be
 * resolved this way.
 */
export async function internalFetch(url: string, timeoutMs: number): Promise<Response> {
  const signal = AbortSignal.timeout(timeoutMs);
  const target = new URL(url);
  const address = await resolve4(target.hostname).then(
    (addresses) => addresses[0],
    () => undefined,
  );
  if (address) target.hostname = address;
  return fetch(target, { cache: "no-store", signal });
}
