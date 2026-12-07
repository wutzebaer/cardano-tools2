import { nftImage } from "../../nftImage";
import { loadWrapped, wrappedYear } from "../../wrappedLogic";

/** The square picture a Wrapped NFT gets, for the preview on the mint page. */
export async function GET(_request: Request, { params }: { params: Promise<{ address: string }> }) {
  const data = await loadWrapped(decodeURIComponent((await params).address), wrappedYear());
  if ("error" in data) return new Response(data.error, { status: 404 });
  return nftImage(data);
}
