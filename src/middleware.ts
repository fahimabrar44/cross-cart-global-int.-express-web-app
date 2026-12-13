import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

/**
 * CORS is opt-in and configured with a comma-separated allowlist:
 *   CORS_ALLOWED_ORIGINS=https://app.example.com,https://admin.example.com
 *
 * Leaving it unset keeps the API same-origin only, which is the safe default
 * for cookie-authenticated browser sessions. API clients using Bearer tokens
 * do not need CORS at all.
 */
const configuredOrigins = (process.env.CORS_ALLOWED_ORIGINS || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const allowAll = configuredOrigins.includes("*");
const configuredAllowedOrigins = configuredOrigins.filter(
  (origin) => origin !== "*"
);

/**
 * Expo's web dev server origins. These are always allowed for local previews,
 * but without cookie credentials — the mobile client authenticates with
 * Bearer tokens, not browser cookies. This avoids exposing cookie-based
 * sessions to arbitrary localhost pages while keeping Expo web usable.
 */
const EXPO_WEB_ORIGINS = [
  "http://localhost:8081",
  "http://localhost:19006",
  "http://127.0.0.1:8081",
  "http://127.0.0.1:19006",
];

const allowedOrigins = [...configuredAllowedOrigins, ...EXPO_WEB_ORIGINS];

const ALLOWED_METHODS = "GET, POST, PUT, PATCH, DELETE, OPTIONS";
const ALLOWED_HEADERS =
  "Accept, Content-Type, Authorization, X-Requested-With, X-Client-Platform, X-App-Version";

function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin) return {};

  const allowed = allowAll || allowedOrigins.includes(origin);
  if (!allowed) return {};

  // Credentials (cookies) cannot be combined with a wildcard origin.
  if (allowAll) {
    return { "Access-Control-Allow-Origin": "*" };
  }

  // Local Expo preview: Bearer-token requests only, never cookies.
  if (
    EXPO_WEB_ORIGINS.includes(origin) &&
    !configuredAllowedOrigins.includes(origin)
  ) {
    return {
      "Access-Control-Allow-Origin": origin,
      Vary: "Origin",
    };
  }

  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    Vary: "Origin",
  };
}

export function middleware(req: NextRequest) {
  const origin = req.headers.get("origin");
  const headers = corsHeaders(origin);

  if (req.method === "OPTIONS") {
    return new NextResponse(null, {
      status: 200,
      headers: {
        ...headers,
        "Access-Control-Allow-Methods": ALLOWED_METHODS,
        "Access-Control-Allow-Headers": ALLOWED_HEADERS,
        "Access-Control-Max-Age": "86400",
      },
    });
  }

  const response = NextResponse.next();
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

export const config = { matcher: "/api/:path*" };
