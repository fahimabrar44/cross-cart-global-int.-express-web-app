import { createApiHandler } from "@/server/common/apiWrapper";
import { successResponse } from "@/server/common/response";

/**
 * GET /api/v1/mobile/config
 *
 * Public, cacheable branding and support configuration for the mobile app.
 * Values can be overridden per environment without shipping a new build.
 */
export const GET = createApiHandler(
  async ({ req }) => {
  const response = successResponse({
    status: 200,
    message: "Mobile configuration fetched",
    data: {
      appName: "CrossCart Global",
      appTagline: "International courier, made simple.",
      website: process.env.PUBLIC_APP_URL || "https://www.crosscartglobal.com",
      supportEmail:
        process.env.SUPPORT_EMAIL ||
        process.env.EMAIL_USER ||
        "support@crosscartglobal.com",
      supportPhone: process.env.SUPPORT_PHONE || "+1 (000) 000-0000",
      currency: "USD",
      weightUnit: "kg",
      minimumSupportedVersion: "1.0.0",
      latestVersion: "1.0.0",
      socials: {
        facebook: "https://www.facebook.com/crosscartglobal",
        instagram: "https://www.instagram.com/crosscartglobal",
        linkedin: "https://www.linkedin.com/company/crosscartglobal",
      },
      features: {
        tracking: true,
        onlineOrders: true,
        pickups: true,
        notifications: true,
        analytics: true,
      },
    },
    meta: { cacheSeconds: 300 },
    req,
  });
  response.headers.set(
    "Cache-Control",
    "public, s-maxage=300, stale-while-revalidate=600"
  );
  return response;
  },
  { notifyActivity: false }
);
