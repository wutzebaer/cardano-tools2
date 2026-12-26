import { SITE_URL } from "@cardano/site";
import type { MetadataRoute } from "next";

/**
 * Search engines may read every page except the server's own endpoints and the IPFS gateway, whose files are no pages
 * of the site. The _rsc addresses are what Next.js loads ahead for the links of a page: the same pages once more, in a
 * form no search result can show.
 */
export default function robots(): MetadataRoute.Robots {
  // a copy of the site under another address, a beta for one, stays out of the search engines
  if (SITE_URL !== "https://cardano-tools.io") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/pool-post/", "/ipfs/", "/*?_rsc=", "/*&_rsc="] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
