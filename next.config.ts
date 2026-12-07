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
