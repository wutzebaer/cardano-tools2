import type { Transaction } from "@emurgo/cardano-serialization-lib-browser";

/** What a transaction of the site does, told from the transaction itself and the page it was sent from. */
export function transactionKind(tx: Transaction, pathname: string) {
  const body = tx.body();
  const mint = body.mint();
  if (mint) {
    const minted = mint.as_positive_multiasset().len() > 0;
    // only the drop contract runs a script when it mints
    const scripted = (tx.witness_set().redeemers()?.len() ?? 0) > 0;
    if (scripted) return minted ? (pathname.startsWith("/drop/") ? "drop-buy" : "drop-create") : "drop-burn";
    return minted ? "mint" : "burn";
  }
  if (body.voting_procedures()) return "vote";
  if ((body.certs()?.len() ?? 0) > 0) return "delegation";
  if ((body.withdrawals()?.len() ?? 0) > 0) return "withdrawal";
  return "send";
}

/** Tells the site that a transaction was sent, for the operator's count. Only its kind and its hash, which is public. */
export function reportTransaction(tx: Transaction, txHash: string) {
  if (typeof window === "undefined") return;
  try {
    const pathname = window.location.pathname;
    navigator.sendBeacon("/api/stats", new Blob([JSON.stringify({ path: pathname, kind: transactionKind(tx, pathname), txHash })], { type: "application/json" }));
  } catch {
    // a count is not worth an error
  }
}
