import { NextRequest } from "next/server";
import connectDB from "@/config/db";
import { Review } from "@/server/models/Review.model";
import { successResponse, errorResponse } from "@/server/common/response";
import { createAuthHandler } from "@/server/common/apiWrapper";
import { AuthMiddleware } from "@/middleware/auth";
import { Types } from "mongoose";
import { withTtlCache, invalidateReferenceData } from "@/server/services/referenceCache";

const REF_TTL_MS = 5 * 60 * 1000;

type GetQuery = {
  user?: string;
  status?: string;
  rating?: string;
  page?: string;
  limit?: string;
  sortBy?: string;
  sortOrder?: string;
  search?: string;
};

export async function GET(req: NextRequest) {
  try {
    await connectDB();

    // Admins/moderators (JWT or API key) manage this data and must see fresh
    // results, so skip the cache for them. The in-memory cache isn't shared
    // across serverless instances, so relying on it for admins would otherwise
    // show stale data after an edit. Public/API-key consumers stay cached.
    let isInternal = false;
    const apiKey = req.headers.get("X-API-Key") || req.headers.get("x-api-key");
    if (apiKey) {
      const apiAuth = await AuthMiddleware.validateApiKey(req);
      if (!apiAuth.success && apiAuth.response) return apiAuth.response;
      isInternal = ["super_admin", "admin", "moderator"].includes(apiAuth.user?.role || "");
    } else {
      const authResult = await AuthMiddleware.authenticate(req);
      isInternal = ["super_admin", "admin", "moderator"].includes(authResult.user?.role || "");
    }

    const url = new URL(req.url);
    const q: GetQuery = Object.fromEntries(url.searchParams.entries());

    const page = Math.max(1, parseInt(q.page || "1", 10));
    const limit = Math.max(1, Math.min(200, parseInt(q.limit || "20", 10)));
    const skip = (page - 1) * limit;

    const cacheKey = `reviews:list:${q.user ?? ""}|${q.status ?? ""}|${q.rating ?? ""}|${q.search ?? ""}|${q.sortBy ?? ""}|${q.sortOrder ?? ""}|${page}|${limit}`;

    const loadReviews = async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const query: any = {};

      if (q.user && Types.ObjectId.isValid(q.user)) query.user = new Types.ObjectId(q.user);
      // Moderation states are internal. Public callers only see approved
      // reviews, regardless of the status query parameter they send.
      if (isInternal) {
        if (q.status) query.status = q.status;
      } else {
        query.status = "approved";
      }
      if (q.rating) query.rating = Number(q.rating);
      if (q.search) query.$or = [{ comment: { $regex: q.search, $options: "i" } }];

      const allowedSortFields = new Set(["createdAt", "updatedAt", "rating", "helpfulCount"]);
      const sortBy = allowedSortFields.has(q.sortBy || "") ? q.sortBy : "createdAt";
      const sortOrder = (q.sortOrder || "desc").toLowerCase() === "asc" ? 1 : -1;

      const total = await Review.countDocuments(query);
      const reviews = await Review.find(query).populate("user")
        .sort({ [sortBy as string]: sortOrder })
        .skip(skip)
        .limit(limit)
        .lean();

      return { total, reviews };
    };

    const result = isInternal
      ? await loadReviews()
      : await withTtlCache<{ total: number; reviews: unknown[] }>(
          cacheKey,
          REF_TTL_MS,
          loadReviews
        );

    return successResponse({
      status: 200,
      message: "Reviews fetched successfully",
      data: result.reviews,
      meta: { page, limit, total: result.total, totalPages: Math.max(1, Math.ceil(result.total / limit)) },
      req,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to fetch reviews";
    return errorResponse({ status: 500, message: msg, error, req });
  }
}

export const POST = createAuthHandler(async ({ req }) => {
  try {
    await connectDB();
    
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body = (await req.json()) as any;

    if (!body.user || !Types.ObjectId.isValid(body.user)) return errorResponse({ status: 400, message: "user is required", req });
    if (!body.rating || Number(body.rating) < 1 || Number(body.rating) > 5) return errorResponse({ status: 400, message: "rating must be between 1 and 5", req });
    if (!body.comment || typeof body.comment !== "string") return errorResponse({ status: 400, message: "comment is required", req });

    const review = new Review({
      user: body.user,
      rating: Number(body.rating),
      comment: body.comment,
      isVerified: !!body.isVerified,
      isFeatured: !!body.isFeatured,
      helpfulCount: body.helpfulCount ? Number(body.helpfulCount) : 0,
      status: body.status || "pending",
    });

    await review.save();
    invalidateReferenceData("reviews");

    return successResponse({ status: 201, message: "Review created successfully", data: review, req });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to create review";
    return errorResponse({ status: 500, message: msg, error, req });
  }
});
