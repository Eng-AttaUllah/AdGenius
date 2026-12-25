import type { NextConfig } from "next";

/**
 * All browser traffic stays same-origin under `/api/*` and `/media/*`. The
 * Route Handlers under `app/api` and `app/media` proxy those paths to the
 * runtime backend URL (`BACKEND_SERVICE_URL` from a Vercel Service binding, or
 * `BACKEND_URL` locally), since bindings are not available during builds.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
