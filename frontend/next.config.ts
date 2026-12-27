import type { NextConfig } from "next";

const backendOrigin = (process.env.API_URL ?? "").replace(/\/$/, "");
const useBackendProxy =
  /^https?:\/\//.test(backendOrigin) &&
  !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(backendOrigin);

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.178"],
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "fastly.picsum.photos" },
      { protocol: "https", hostname: "images.unsplash.com" },
    ],
  },
  async rewrites() {
    if (!useBackendProxy) return [];
    return [
      { source: "/api/:path*", destination: `${backendOrigin}/api/:path*` },
      { source: "/uploads/:path*", destination: `${backendOrigin}/uploads/:path*` },
    ];
  },
};

export default nextConfig;
