import { getRegistryEntry } from "@cardano/tokenRegistry";

const POLICY_LENGTH = 56;

/** The picture a token has in the Cardano Token Registry, for the lists: they do not carry it in their data. */
export async function GET(_request: Request, { params }: { params: Promise<{ subject: string }> }) {
  const { subject } = await params;
  const entry = /^[0-9a-f]{56,120}$/.test(subject) ? await getRegistryEntry(subject.slice(0, POLICY_LENGTH), subject.slice(POLICY_LENGTH)) : null;
  const base64 = entry?.logo?.split(",")[1];
  if (!base64) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=3600" } });
  }
  return new Response(Buffer.from(base64, "base64"), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" },
  });
}
