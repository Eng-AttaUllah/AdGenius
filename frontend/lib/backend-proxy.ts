import type { NextRequest } from "next/server";

/**
 * Server-side proxy used by the Next.js Route Handlers under `app/api` and
 * `app/media`.
 *
 * `BACKEND_SERVICE_URL` is injected by the Vercel Service binding at runtime;
 * `BACKEND_URL` remains supported for local/manual deployments. The value is
 * read on every request so it is not needed at build time. Locally it falls
 * back to the FastAPI development server.
 */
const DEFAULT_BACKEND_URL = "http://127.0.0.1:8000";
const HEALTH_TIMEOUT_MS = 8_000;
const DEFAULT_TIMEOUT_MS = 55_000;

const REQUEST_HEADERS_TO_STRIP = new Set([
  "accept-encoding",
  "connection",
  "content-length",
  "expect",
  "host",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

const RESPONSE_HEADERS_TO_STRIP = new Set([
  "connection",
  "content-encoding",
  "content-length",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

function backendBaseUrl(): string {
  const configured =
    process.env.BACKEND_SERVICE_URL?.trim() ||
    process.env.BACKEND_URL?.trim();
  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("BACKEND_SERVICE_URL or BACKEND_URL is not configured.");
    }
    return DEFAULT_BACKEND_URL;
  }

  let parsed: URL;
  try {
    parsed = new URL(configured);
  } catch {
    throw new Error("Backend service URL must be an absolute URL.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Backend service URL must use http or https.");
  }
  return configured.replace(/\/+$/, "");
}

export async function proxyToBackend(request: NextRequest): Promise<Response> {
  let target: string;
  try {
    target = `${backendBaseUrl()}${request.nextUrl.pathname}${request.nextUrl.search}`;
  } catch (error) {
    console.error("Invalid backend service URL configuration", error);
    return Response.json(
      {
        detail: {
          code: "BACKEND_MISCONFIGURED",
          message: "The backend service URL is not configured correctly.",
          fields: [],
        },
      },
      { status: 500 },
    );
  }

  const headers = new Headers(request.headers);
  for (const header of REQUEST_HEADERS_TO_STRIP) headers.delete(header);

  const controller = new AbortController();
  const timeoutMs =
    request.nextUrl.pathname === "/api/health" ? HEALTH_TIMEOUT_MS : DEFAULT_TIMEOUT_MS;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  const init: RequestInit & { duplex?: "half" } = {
    method: request.method,
    headers,
    redirect: "manual",
    cache: "no-store",
    signal: controller.signal,
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    if (request.body) init.duplex = "half";
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, init);
  } catch (error) {
    if (controller.signal.aborted) {
      console.error(`Backend request timed out: ${request.method} ${request.nextUrl.pathname}`);
      return Response.json(
        {
          detail: {
            code: "BACKEND_TIMEOUT",
            message: "The AdGenius API took too long to respond. Please try again.",
            fields: [],
          },
        },
        { status: 504 },
      );
    }
    console.error(`Backend request failed: ${request.method} ${request.nextUrl.pathname}`, error);
    return Response.json(
      {
        detail: {
          code: "BACKEND_UNAVAILABLE",
          message: "We couldn't reach the AdGenius backend service. Please try again in a moment.",
          fields: [],
        },
      },
      { status: 502 },
    );
  } finally {
    clearTimeout(timeout);
  }

  const responseHeaders = new Headers(upstream.headers);
  for (const header of RESPONSE_HEADERS_TO_STRIP) responseHeaders.delete(header);
  if (typeof upstream.headers.getSetCookie === "function") {
    const cookies = upstream.headers.getSetCookie();
    if (cookies.length > 0) {
      responseHeaders.delete("set-cookie");
      for (const cookie of cookies) responseHeaders.append("set-cookie", cookie);
    }
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
}
