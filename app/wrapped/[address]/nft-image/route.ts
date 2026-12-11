import { coverImage, coverImageCyan, MINT_LOOK, nftImage, nftImageCyan, type NftLook } from "../../nftImage";
import { loadWrapped, wrappedYear } from "../../wrappedLogic";

/**
 * The square picture a Wrapped NFT gets, for the preview on the mint page: in the look newly minted NFTs get. `?look=`
 * shows the other look, `?cover` the cover of the collection, `?number=` the picture with a number as a minted NFT has it.
 */
export async function GET(request: Request, { params }: { params: Promise<{ address: string }> }) {
  const query = new URL(request.url).searchParams;
  const asked = query.get("look");
  const look: NftLook = asked === "cyan" || asked === "classic" ? asked : MINT_LOOK;
  const year = wrappedYear();
  if (query.has("cover")) return look === "cyan" ? coverImageCyan(year) : coverImage(year);
  const data = await loadWrapped(decodeURIComponent((await params).address), year);
  if ("error" in data) return new Response(data.error, { status: 404 });
  const numberText = query.get("number");
  const number = numberText != null && /^\d{1,4}$/.test(numberText) ? Number(numberText) : undefined;
  return look === "cyan" ? nftImageCyan(data, number) : nftImage(data, number);
}
