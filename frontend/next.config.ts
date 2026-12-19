import type { NextConfig } from "next";

/**
 * All browser traffic is sent to same-origin `/api/*` and `/media/*` paths and
 * proxied to the FastAPI backend. This keeps the OpenAI key strictly on the
 * backend and avoids CORS headaches in development and production.
 */
const backendUrl = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backendUrl}/api/:path*` },
      { source: "/media/:path*", destination: `${backendUrl}/media/:path*` },
    ];
  },
};

export default nextConfig;
