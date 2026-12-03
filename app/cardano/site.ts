/** The public address of the site, without a slash at its end. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://cardano-tools.io").replace(/\/$/, "");

/** Where a request came from, as the proxy in front of the site reports it. */
export const forwardedFor = (headers: Headers) => headers.get("x-forwarded-for")?.split(",")[0].trim();
