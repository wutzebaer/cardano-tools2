import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // self contained server in .next/standalone for the Docker image
  output: "standalone",

  // the server builds the Wrapped mint with the Node.js build of the library; its WebAssembly is read from disk
  serverExternalPackages: ["@emurgo/cardano-serialization-lib-nodejs"],
  outputFileTracingIncludes: {
    "/mint": ["./node_modules/@emurgo/cardano-serialization-lib-nodejs/*.wasm"],
  },

  experimental: {
    serverActions: {
      bodySizeLimit: "110mb",
    },
  },

  // addresses of the previous Cardano Tools, so old links and bookmarks keep working
  async redirects() {
    const moved: Record<string, string> = {
      "/latest": "/browse",
      "/chien": "/pool",
      "/royaltiescip27": "/mint",
      "/royalties": "/mint",
      "/reward-stakers": "/rewards",
      "/wallet-statement": "/statement",
      "/burn-address": "/burn",
      // the page was called "Move wallet" for a day
      "/move": "/close",
      "/mint-on-demand": "/mint",
    };
    return Object.entries(moved).map(([source, destination]) => ({ source, destination, permanent: true }));
  },

  // Next.js streams the metadata of a page into <body> for every visitor it does not list here, Googlebot
  // included. Google takes a canonical address only from <head>, so token pages whose data was not cached yet
  // reached Google without one. Its own list (as of Next.js 16.5) with Googlebot added.
  htmlLimitedBots:
    /Googlebot|[\w-]-Google|Google-[\w-]|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight/i,

  cleanDistDir: false,

  images: {
    remotePatterns: [
      {
        hostname: "**",
      },
    ],
  },
};

export default nextConfig;
