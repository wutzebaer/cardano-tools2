import { SITE_URL } from "@cardano/site";
import type { MetadataRoute } from "next";
import { GUIDES } from "./guides/guides";

/** The pages a search engine should know, the tools first. Pages of single addresses, tokens and drops are left out. */
const PAGES: { path: string; priority: number }[] = [
  { path: "/", priority: 1 },
  { path: "/browse", priority: 0.8 },
  { path: "/mint", priority: 0.9 },
  { path: "/check", priority: 0.9 },
  { path: "/wrapped", priority: 0.8 },
  { path: "/tax", priority: 0.9 },
  { path: "/statement", priority: 0.8 },
  { path: "/votes", priority: 0.8 },
  { path: "/rewards", priority: 0.7 },
  { path: "/retired-pools", priority: 0.7 },
  { path: "/treasury", priority: 0.7 },
  { path: "/my", priority: 0.7 },
  { path: "/collection", priority: 0.7 },
  { path: "/burn", priority: 0.6 },
  { path: "/gift", priority: 0.7 },
  { path: "/timelock", priority: 0.6 },
  { path: "/tidy", priority: 0.6 },
  { path: "/close", priority: 0.6 },
  { path: "/pool", priority: 0.6 },
  { path: "/koios", priority: 0.5 },
  { path: "/submit", priority: 0.5 },
  { path: "/mcp", priority: 0.6 },
  { path: "/guides", priority: 0.7 },
  ...GUIDES.map((item) => ({ path: `/guides/${item.slug}`, priority: 0.8 })),
  { path: "/legal/imprint", priority: 0.1 },
  { path: "/legal/privacy", priority: 0.1 },
  { path: "/legal/terms", priority: 0.1 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map(({ path, priority }) => ({ url: SITE_URL + (path === "/" ? "" : path), priority }));
}
