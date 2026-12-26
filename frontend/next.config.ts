import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Izinkan akses dev dari jaringan lokal (mis. 192.168.x.x:3000) agar HMR dan hidrasi berjalan.
  allowedDevOrigins: ["127.0.0.1", "localhost", "192.168.*.*", "10.*.*.*"],
  devIndicators: false,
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
};

export default nextConfig;
