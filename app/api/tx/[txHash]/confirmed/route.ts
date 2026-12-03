import { isTransactionConfirmed } from "@cardano/dbsync";
import { isTxHash } from "@cardano/validation";

/**
 * Whether a transaction is on-chain. A page follows its transaction through this address instead of a
 * server action, because a server action of a page that was loaded before a release no longer exists after it.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ txHash: string }> }) {
  const { txHash } = await params;
  // a hash in capitals is taken as well, as it always was
  if (!isTxHash(txHash.toLowerCase())) {
    return Response.json({ error: "Not a transaction hash" }, { status: 400 });
  }
  try {
    return Response.json({ confirmed: Boolean(await isTransactionConfirmed(txHash)) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Chain data is not available" }, { status: 503 });
  }
}
