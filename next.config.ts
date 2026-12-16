import type { NextConfig } from "next";

/**
 * The site serves the old WordPress URLs as they were (see src/lib/routes.ts and
 * src/proxy.ts). Only a few extra old addresses need a permanent redirect.
 */
const legacy: [string, string][] = [
  ["/tr/urunlerimiz/airviatech-aggregator", "/tr/products/airviatech-havayolu-aggregator/"],
  ["/tr/urunlerimiz/airviatech-api", "/tr/products/airviatech-tek-api/"],
];

const nextConfig: NextConfig = {
  // the old site's URLs all end with a slash
  trailingSlash: true,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async redirects() {
    return legacy.map(([source, destination]) => ({ source, destination, permanent: true }));
  },
};

export default nextConfig;
