import type { NextConfig } from "next";

/**
 * All browser traffic stays same-origin under `/api/*` and `/media/*`. The
 * Route Handlers under `app/api` and `app/media` proxy those paths to
 * `process.env.BACKEND_URL` at runtime, which works with Vercel Service
 * bindings (bindings are not available during builds) and local development.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
