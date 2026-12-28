import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every screen shows live business data, so pages are always rendered fresh.
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The database migration files are read at runtime on first start.
  outputFileTracingIncludes: {
    "/**/*": ["./drizzle/**/*"],
  },
  serverExternalPackages: ["@electric-sql/pglite", "exceljs"],
};

export default nextConfig;
