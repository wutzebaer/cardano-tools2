import { forwardedFor } from "@cardano/site";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { allowRequest, REQUESTS_PER_MINUTE } from "@/app/mcp/rateLimit";
import { createMcpServer } from "@/app/mcp/server";

/**
 * The MCP server for AI agents, over Streamable HTTP. Stateless: every request gets a server of its own, so there
 * are no sessions to keep and any instance of the site can answer. The page /mcp tells people how to use it.
 */

// agents in a browser (inspectors, web clients) call from other origins; there are no cookies to protect
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, accept, authorization, mcp-protocol-version, mcp-session-id, last-event-id",
  "access-control-expose-headers": "mcp-session-id, mcp-protocol-version",
};

const withCors = (response: Response) => {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(CORS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
};

const rpcError = (status: number, code: number, message: string) =>
  withCors(Response.json({ jsonrpc: "2.0", error: { code, message }, id: null }, { status, headers: status === 429 ? { "retry-after": "60" } : {} }));

export async function POST(request: Request) {
  if (!allowRequest(forwardedFor(request.headers) ?? "unknown")) {
    return rpcError(429, -32000, `Too many requests: up to ${REQUESTS_PER_MINUTE} per minute per IP address.`);
  }
  const server = await createMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return withCors(await transport.handleRequest(request));
  } finally {
    // the answer is complete with JSON responses, nothing is left to stream
    void server.close();
  }
}

/** A person who opens the address in a browser gets the page about it; there is no stream to subscribe to. */
export async function GET(request: Request) {
  if (request.headers.get("accept")?.includes("text/html")) return new Response(null, { status: 303, headers: { location: "/mcp" } });
  return rpcError(405, -32000, "Method not allowed: this server is stateless, send JSON-RPC with POST.");
}

export async function DELETE() {
  return rpcError(405, -32000, "Method not allowed: this server keeps no sessions.");
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
