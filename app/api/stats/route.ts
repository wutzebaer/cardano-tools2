import { countTransaction, countView, metricsText } from "../../stats/statsStore";

const BOTS = /bot|crawl|spider|headless|preview|monitor|lighthouse/i;

/**
 * The counts for Prometheus. Only for the operator: a request that came through the proxy from outside carries the
 * address it was forwarded for and is turned away, the scrape inside the server's network does not.
 */
export async function GET(request: Request) {
  if (request.headers.get("x-forwarded-for") || request.headers.get("x-forwarded-host")) return new Response("Not found", { status: 404 });
  return new Response(await metricsText(), { headers: { "content-type": "text/plain; version=0.0.4; charset=utf-8", "cache-control": "no-store" } });
}

/** A page of the site reports that it was opened, or that a transaction was sent from it. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { path?: unknown; kind?: unknown; txHash?: unknown } | null;
  const pathname = typeof body?.path === "string" && body.path.startsWith("/") ? body.path.slice(0, 200) : null;
  const browser = request.headers.get("user-agent") ?? "";
  if (pathname && !BOTS.test(browser)) {
    if (typeof body?.kind === "string" && typeof body.txHash === "string") await countTransaction(body.kind, pathname, body.txHash);
    else await countView(pathname, request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "", browser);
  }
  return new Response(null, { status: 204 });
}
