import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/jerry", destination: "/jerry-log", permanent: true },
      { source: "/settings", destination: "/jerry-log/settings", permanent: true },
    ];
  },
};

export default nextConfig;
