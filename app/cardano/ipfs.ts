/** Addresses of files as tokens name them, as links a browser can load. Imported by the tests: no path aliases in here. */

const IPFS_PROVIDERS = ["https://cardano-tools.io/ipfs/"];

export function toIpfsUrl(ipfs?: string | string[] | null) {
  if (!ipfs) {
    return "";
  }

  const uri = Array.isArray(ipfs) ? ipfs.join("") : ipfs;

  if (uri.startsWith("data:") || uri.startsWith("http://") || uri.startsWith("https://")) {
    return uri;
  }

  if (uri.startsWith("ar://")) {
    return `https://arweave.net/${uri.slice("ar://".length)}`;
  }

  const ipfsProvider = IPFS_PROVIDERS[Math.floor(Math.random() * IPFS_PROVIDERS.length)];
  return ipfsProvider + uri.replace("ipfs://ipfs/", "").replace("ipfs://", "").replace("ipfs/", "");
}
