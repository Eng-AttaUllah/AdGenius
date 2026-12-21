import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE =
  process.env.SESSION_COOKIE_NAME?.trim() || "adgenius_session";

const PUBLIC_PATHS = new Set([
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
]);

const PUBLIC_PREFIXES = [
  "/api",
  "/media",
  "/_next",
  "/fonts",
];

/**
 * Optimistic route guard: protected app pages require a session cookie.
 * The backend remains the source of truth and validates the cookie on every
 * request; the client AuthProvider also restores and enforces the session.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (
    PUBLIC_PATHS.has(pathname) ||
    PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  ) {
    return NextResponse.next();
  }

  // Never redirect static assets or file-like requests.
  if (/\.[a-zA-Z0-9]{1,8}$/.test(pathname)) {
    return NextResponse.next();
  }

  if (!request.cookies.has(SESSION_COOKIE)) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    if (pathname && pathname !== "/") {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|media|_next|fonts|favicon.ico).*)"],
};
