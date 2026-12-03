/**
 * The chain data API (cardano-db-sync-api) for code that runs on the server only. Not a "use server" module on
 * purpose: every export of such a module can be called from a browser, and nothing here is meant to be.
 */

/** Base address of the API. Read when asked for: the environment is not complete while the site is built. */
export const chainApiUrl = () => process.env.CARDANO_DBSYNC_API_URL;

/** A request to the API. How fresh an answer has to be and how long to wait for it is for the caller to say. */
export const chainFetch = (path: string, init?: RequestInit) => fetch(`${chainApiUrl()}${path}`, init);

/** An answer as text, never from a cache and waited for up to a minute. Throws when the API fails or answers an error. */
export async function chainText(path: string): Promise<string> {
  const response = await chainFetch(path, { cache: "no-store", signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`chain data: ${response.status}`);
  return response.text();
}

/** Like `chainText`, read as JSON. Null for the empty body the API answers an unknown address or pool with. */
export async function chainJson<T>(path: string): Promise<T | null> {
  const text = await chainText(path);
  return text ? (JSON.parse(text) as T) : null;
}
