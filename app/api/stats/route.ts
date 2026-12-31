import { forwardedFor } from "@cardano/site";
import { countLoad, countTransaction, countView, metricsText } from "@/app/stats/statsStore";

const BOTS = /bot|crawl|spider|headless|preview|monitor|lighthouse/i;

/** Names the server goes by inside its own network, which no request from outside arrives under. */
const INSIDE = /^(cardano-tools|localhost|127\.0\.0\.1)(:\d+)?$/;

/**
 * The counts for Prometheus. Only for the operator: the proxy passes on requests for the public name of the site
 * only, so a request under the name the server has inside its network comes from there.
 */
export async function GET(request: Request) {
  if (!INSIDE.test(request.headers.get("host") ?? "")) return new Response("Not found", { status: 404 });
  return new Response(await metricsText(), { headers: { "content-type": "text/plain; version=0.0.4; charset=utf-8", "cache-control": "no-store" } });
}

/**
 * A page of the site reports that it was loaded, that a person opened it, or that a transaction was sent from it.
 * A report that does not say by whom is a load: that is what a page sent before the two were told apart.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { path?: unknown; by?: unknown; kind?: unknown; txHash?: unknown } | null;
  const pathname = typeof body?.path === "string" && body.path.startsWith("/") ? body.path.slice(0, 200) : null;
  const browser = request.headers.get("user-agent") ?? "";
  if (pathname && !BOTS.test(browser)) {
    if (typeof body?.kind === "string" && typeof body.txHash === "string") await countTransaction(body.kind, pathname, body.txHash);
    else {
      // "both": a person who is already known as one opened a further page
      if (body?.by !== "person") await countLoad(pathname);
      if (body?.by === "person" || body?.by === "both") await countView(pathname, forwardedFor(request.headers) ?? "", browser);
    }
  }
  return new Response(null, { status: 204 });
}
