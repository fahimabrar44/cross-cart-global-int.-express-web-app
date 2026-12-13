import connectDB from "@/config/db";
import { createAuthHandler } from "@/server/common/apiWrapper";
import { errorResponse, successResponse } from "@/server/common/response";
import { escapeRegex } from "@/server/common/regex";
import { isStaffRole } from "@/lib/roles";
import { Address } from "@/server/models/Address.model";
import { Pickup } from "@/server/models/Pickup.model";
import { User } from "@/server/models/User.model";
import { notificationService } from "@/services/notificationService";
import { Types } from "mongoose";

type GetQuery = {
  status?: string;
  user?: string;
  moderator?: string;
  assigned?: string;
  search?: string;
  preferredDateFrom?: string;
  preferredDateTo?: string;
  page?: string;
  limit?: string;
  sortBy?: string;
  sortOrder?: string;
};

function validCoordinate(lat: unknown, lng: unknown): [number, number] | null {
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }
  return [longitude, latitude];
}

// GET: users see their own pickups; staff can see and filter everything.
export const GET = createAuthHandler(async ({ req, user }) => {
  try {
    await connectDB();

    const url = new URL(req.url);
    const q: GetQuery = Object.fromEntries(url.searchParams.entries());

    const page = Math.max(1, parseInt(q.page || "1", 10) || 1);
    const limit = Math.max(1, Math.min(200, parseInt(q.limit || "20", 10) || 20));
    const skip = (page - 1) * limit;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const query: any = {};
    // Scope only by ownership/search so dashboard counters don't change when a
    // status or assignment filter is selected.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const countsQuery: any = {};

    if (!isStaffRole(user?.role)) {
      query.user = new Types.ObjectId(user!.id);
      countsQuery.user = new Types.ObjectId(user!.id);
    } else {
      if (q.user && Types.ObjectId.isValid(q.user)) {
        query.user = new Types.ObjectId(q.user);
        countsQuery.user = new Types.ObjectId(q.user);
      }
      if (q.moderator && Types.ObjectId.isValid(q.moderator)) {
        query.moderator = new Types.ObjectId(q.moderator);
        countsQuery.moderator = new Types.ObjectId(q.moderator);
      }
      if (q.assigned === "me" && user) {
        query.moderator = new Types.ObjectId(user.id);
      }
      if (q.assigned === "unassigned") {
        query.moderator = null;
      }
    }

    if (q.status && q.status !== "all") {
      const statuses = q.status.split(",").map((status) => status.trim()).filter(Boolean);
      query.status = statuses.length === 1 ? statuses[0] : { $in: statuses };
    }

    if (q.preferredDateFrom || q.preferredDateTo) {
      query.preferredDate = {};
      if (q.preferredDateFrom) {
        const date = new Date(q.preferredDateFrom);
        if (!Number.isNaN(date.getTime())) query.preferredDate.$gte = date;
      }
      if (q.preferredDateTo) {
        const date = new Date(q.preferredDateTo);
        if (!Number.isNaN(date.getTime())) query.preferredDate.$lte = date;
      }
      if (Object.keys(query.preferredDate).length === 0) delete query.preferredDate;
    }

    if (q.search?.trim()) {
      const regex = { $regex: escapeRegex(q.search.trim()), $options: "i" };
      const search = [
        { notes: regex },
        { locationLabel: regex },
        { packageDetails: regex },
      ];
      query.$or = search;
      countsQuery.$or = search;
    }

    const allowedSortFields = new Set([
      "createdAt",
      "preferredDate",
      "status",
      "cost",
      "assignedAt",
      "completedAt",
    ]);
    const sortBy = allowedSortFields.has(q.sortBy || "") ? (q.sortBy as string) : "preferredDate";
    const sortOrder = (q.sortOrder || "asc").toLowerCase() === "desc" ? -1 : 1;
    const sort: Record<string, 1 | -1> = { [sortBy]: sortOrder };

    const [total, pickups, pending, assigned, inProgress, completed] = await Promise.all([
      Pickup.countDocuments(query),
      Pickup.find(query)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .populate("user", "name email phone role avatar")
        .populate("moderator", "name email phone role avatar")
        .populate("assignedBy", "name email role")
        .populate("address")
        .lean(),
      Pickup.countDocuments({ ...countsQuery, status: "pending" }),
      Pickup.countDocuments({
        ...countsQuery,
        status: { $in: ["scheduled", "in-progress"] },
        moderator: { $ne: null },
      }),
      Pickup.countDocuments({ ...countsQuery, status: "in-progress" }),
      Pickup.countDocuments({ ...countsQuery, status: "completed" }),
    ]);

    return successResponse({
      status: 200,
      message: "Pickups fetched successfully",
      data: pickups,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        counts: { pending, assigned, inProgress, completed },
        userRole: user?.role || "guest",
      },
      req,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch pickups";
    return errorResponse({ status: 500, message, error, req });
  }
});

// POST: create a pickup request with an optional live GPS location.
export const POST = createAuthHandler(async ({ req, user }) => {
  try {
    await connectDB();

    if (!user) {
      return errorResponse({
        status: 401,
        message: "Please sign in to request a pickup",
        req,
      });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body = (await req.json().catch(() => ({}))) as any;

    let userId = "";
    if (!isStaffRole(user.role)) {
      // A customer may only create pickups for their own account.
      userId = user.id;
    } else {
      userId = String(body.user || "").trim();
    }

    if (!userId || !Types.ObjectId.isValid(userId)) {
      return errorResponse({ status: 400, message: "A valid user is required", req });
    }
    if (!body.address || !Types.ObjectId.isValid(body.address)) {
      return errorResponse({ status: 400, message: "A valid pickup address is required", req });
    }

    const targetUser = await User.findById(userId).select("name email phone");
    if (!targetUser) {
      return errorResponse({ status: 404, message: "User not found", req });
    }

    const address = await Address.findOne({
      _id: body.address,
      user: targetUser._id,
      isDeleted: false,
    });
    if (!address) {
      return errorResponse({
        status: 404,
        message: "Pickup address not found for this customer",
        req,
      });
    }

    const preferredDate = new Date(body.preferredDate);
    if (Number.isNaN(preferredDate.getTime())) {
      return errorResponse({ status: 400, message: "A valid preferred date is required", req });
    }
    if (preferredDate.getTime() < Date.now() - 60 * 60 * 1000) {
      return errorResponse({ status: 400, message: "Preferred date must be in the future", req });
    }

    const coordinates = validCoordinate(
      body.location?.coordinates?.[1] ?? body.latitude,
      body.location?.coordinates?.[0] ?? body.longitude
    );
    if (body.location !== undefined && !coordinates) {
      return errorResponse({
        status: 400,
        message: "Location coordinates are invalid",
        req,
      });
    }

    const pickup = new Pickup({
      user: targetUser._id,
      address: address._id,
      preferredDate,
      preferredTimeSlot:
        typeof body.preferredTimeSlot === "string"
          ? body.preferredTimeSlot.trim().slice(0, 50)
          : "",
      notes: typeof body.notes === "string" ? body.notes.trim().slice(0, 1000) : "",
      packageCount: Math.max(1, Math.min(1000, Number(body.packageCount) || 1)),
      packageDetails:
        typeof body.packageDetails === "string"
          ? body.packageDetails.trim().slice(0, 500)
          : "",
      status: "pending",
      cost: 0,
      ...(coordinates
        ? {
            location: { type: "Point" as const, coordinates },
            locationLabel:
              typeof body.locationLabel === "string"
                ? body.locationLabel.trim().slice(0, 500)
                : "",
            locationAccuracy: Number(body.locationAccuracy) || 0,
            locationCapturedAt: new Date(),
          }
        : {}),
    });

    await pickup.save();

    const populatedPickup = await Pickup.findById(pickup._id)
      .populate("user", "name email phone role")
      .populate("address")
      .lean();

    // Confirm to the customer.
    notificationService
      .sendNotification({
        userId: targetUser._id.toString(),
        title: "Pickup Request Received",
        message: `Your pickup for ${preferredDate.toDateString()} has been received. Our team will confirm a courier shortly.`,
        type: "success",
        category: "pickup",
        priority: "normal",
        actionUrl: "/dashboard/pickups",
        actionText: "View pickup",
        channels: ["inapp", "email"],
        data: { pickupId: pickup._id.toString() },
      })
      .catch((error) => console.error("Pickup customer notification failed:", error));

    // Alert all operational staff so a pickup can be assigned quickly.
    User.find({ role: { $in: ["moderator", "admin", "super_admin"] }, isActive: true })
      .select("_id name email phone")
      .lean()
      .then((staff) =>
        Promise.allSettled(
          staff.map((member) =>
            notificationService.sendNotification({
              userId: String(member._id),
              title: "New Pickup Request",
              message: `${targetUser.name} requested a pickup on ${preferredDate.toDateString()}.`,
              type: "info",
              category: "pickup",
              priority: "high",
              actionUrl: "/dashboard/pickups",
              actionText: "Assign pickup",
              channels: ["inapp"],
              data: { pickupId: pickup._id.toString() },
            })
          )
        )
      )
      .catch((error) => console.error("Pickup staff notification failed:", error));

    return successResponse({
      status: 201,
      message: "Pickup request created successfully",
      data: {
        ...populatedPickup,
        instructions: user
          ? "Your pickup request has been submitted. You will receive updates in the app."
          : "Your pickup request has been submitted. Save the pickup ID for future reference.",
        estimatedProcessingTime: "24-48 hours",
      },
      req,
    });
  } catch (error: unknown) {
    console.error("Pickup POST error:", error);
    const message = error instanceof Error ? error.message : "Failed to create pickup request";
    return errorResponse({ status: 500, message, error, req });
  }
});
