import { SITE_URL } from "@cardano/site";
import type { MetadataRoute } from "next";

/** Search engines may read every page except the server's own endpoints and the IPFS gateway, whose files are no pages of the site. */
export default function robots(): MetadataRoute.Robots {
  // a copy of the site under another address, a beta for one, stays out of the search engines
  if (SITE_URL !== "https://cardano-tools.io") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/pool-post/", "/ipfs/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
