import { createMDX } from "fumadocs-mdx/next";
import type { NextConfig } from "next";

import { resolveAnalyticsConfig } from "./src/lib/analytics.ts";
import { securityHeaders } from "./src/lib/security-headers.ts";

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@provisionless/design-system"],
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders({
          isDevelopment: process.env.NODE_ENV !== "production",
          analytics: resolveAnalyticsConfig(process.env).enabled,
        }),
      },
    ];
  },
  async rewrites() {
    return [
      { source: "/docs.md", destination: "/llms.mdx/docs.md" },
      { source: "/docs/:path*.md", destination: "/llms.mdx/docs/:path*.md" },
      { source: "/docs/:path*.txt", destination: "/llms.mdx/docs/:path*.txt" },
    ];
  },
};

const withMDX = createMDX();

export default withMDX(nextConfig);
