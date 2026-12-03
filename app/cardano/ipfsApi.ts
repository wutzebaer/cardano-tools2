/** The IPFS node of the site, for code that runs on the server only. */

/** Base address of the node's API, undefined when none is configured. */
export const ipfsApiUrl = () => process.env.IPFS_API_URL?.replace(/\/$/, "");

/** Reads up to `length` bytes of a file from the node, never from a cache. */
export const ipfsCat = (apiUrl: string, cid: string, length: number, timeoutMs: number) =>
  fetch(`${apiUrl}/api/v0/cat?arg=${cid}&length=${length}`, { method: "POST", cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
