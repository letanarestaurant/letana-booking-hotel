import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  serverExternalPackages: ["@electric-sql/pglite", "pg", "sharp"],
  experimental: {
    agentUpgrade: false,
    serverActions: { bodySizeLimit: 4_200_000 },
  },
};

export default nextConfig;
