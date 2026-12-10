import { SITE_URL } from "@cardano/site";
import type { MetadataRoute } from "next";

/** Search engines may read every page except the server's own endpoints and the IPFS gateway, whose files are no pages of the site. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/pool-post/", "/ipfs/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
