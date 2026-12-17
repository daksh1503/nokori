import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  // Static export: deployed to Vercel as plain files; /api/* is proxied to
  // Cloud Run by vercel.json. Cache Components and Partial Prefetching are not
  // supported with static export, so they stay off.
  output: "export",
  trailingSlash: true,
  cacheComponents: false,
  partialPrefetching: false,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
