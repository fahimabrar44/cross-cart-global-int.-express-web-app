import connectDB from "@/config/db";
import {
  createAuthHandler,
  createAdminHandler,
} from "@/server/common/apiWrapper";
import { errorResponse, successResponse } from "@/server/common/response";
import { isStaffRole } from "@/lib/roles";
import { Pickup, type PickupStatus } from "@/server/models/Pickup.model";
import { User } from "@/server/models/User.model";
import { notificationService } from "@/services/notificationService";
import { Types } from "mongoose";

const PICKUP_STATUSES: PickupStatus[] = [
  "pending",
  "scheduled",
  "in-progress",
  "completed",
  "failed",
  "cancelled",
];

function pickupIdFrom(req: Request): string {
  return new URL(req.url).pathname.split("/").filter(Boolean).pop() || "";
}

function validCoordinates(value: unknown): [number, number] | null {
  const raw = value as { coordinates?: unknown[]; latitude?: unknown; longitude?: unknown } | null;
  const source = raw?.coordinates;
  const latitude = Number(source?.[1] ?? raw?.latitude);
  const longitude = Number(source?.[0] ?? raw?.longitude);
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

async function notifyPickup(
  pickup: InstanceType<typeof Pickup>,
  title: string,
  message: string,
  type: "info" | "success" | "warning" | "error",
  extraUserIds: string[] = []
) {
  const ids = new Set<string>([String(pickup.user)]);
  for (const id of extraUserIds) ids.add(id);
  if (pickup.moderator) ids.add(String(pickup.moderator));

  await Promise.allSettled(
    Array.from(ids).map((userId) =>
      notificationService.sendNotification({
        userId,
        title,
        message,
        type,
        category: "pickup",
        priority: pickup.status === "completed" ? "high" : "normal",
        actionUrl: "/dashboard/pickups",
        actionText: "View pickup",
        channels: ["inapp", "email"],
        data: {
          pickupId: String(pickup._id),
          status: pickup.status,
          location: pickup.location || null,
        },
      })
    )
  );
}

// GET: owner or staff can view a pickup.
export const GET = createAuthHandler(async ({ req, user }) => {
  try {
    await connectDB();
    const pickupId = pickupIdFrom(req);
    if (!Types.ObjectId.isValid(pickupId)) {
      return errorResponse({ status: 400, message: "Invalid pickup ID", req });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const query: any = { _id: new Types.ObjectId(pickupId) };
    if (!isStaffRole(user?.role)) query.user = new Types.ObjectId(user!.id);

    const pickup = await Pickup.findOne(query)
      .populate("user", "name email phone role avatar")
      .populate("moderator", "name email phone role avatar")
      .populate("assignedBy", "name email role")
      .populate("address")
      .lean();

    if (!pickup) {
      return errorResponse({ status: 404, message: "Pickup not found or access denied", req });
    }
    return successResponse({ status: 200, message: "Pickup fetched successfully", data: pickup, req });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch pickup";
    return errorResponse({ status: 500, message, error, req });
  }
});

// PATCH: assignment + status workflow + cost/details for staff; cancel for owner.
export const PATCH = createAuthHandler(async ({ req, user }) => {
  try {
    await connectDB();
    const pickupId = pickupIdFrom(req);
    if (!Types.ObjectId.isValid(pickupId)) {
      return errorResponse({ status: 400, message: "Invalid pickup ID", req });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body = (await req.json().catch(() => ({}))) as any;
    const action = String(body.action || "").trim();
    const staff = isStaffRole(user?.role);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const query: any = { _id: new Types.ObjectId(pickupId) };
    if (!staff) query.user = new Types.ObjectId(user!.id);

    const pickup = await Pickup.findOne(query);
    if (!pickup) {
      return errorResponse({ status: 404, message: "Pickup not found or access denied", req });
    }

    const actorId = new Types.ObjectId(user!.id);
    const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";

    const pushStatus = (status: PickupStatus, customNote?: string) => {
      pickup.status = status;
      pickup.statusHistory.push({
        status,
        note: customNote || note || "",
        updatedBy: actorId,
        timestamp: new Date(),
      });
    };

    if (action === "assign") {
      if (!staff) {
        return errorResponse({ status: 403, message: "Staff access required", req });
      }
      const moderatorId = String(body.moderatorId || "").trim();
      if (!Types.ObjectId.isValid(moderatorId)) {
        return errorResponse({ status: 400, message: "A valid staff member is required", req });
      }
      const moderator = await User.findOne({
        _id: moderatorId,
        isActive: true,
        role: { $in: ["moderator", "admin", "super_admin"] },
      }).select("name email phone role");
      if (!moderator) {
        return errorResponse({ status: 404, message: "Staff member not found", req });
      }

      pickup.moderator = moderator._id;
      pickup.assignedBy = actorId;
      pickup.assignedAt = new Date();
      if (pickup.status === "pending") pushStatus("scheduled", note || `Assigned to ${moderator.name}`);
      else if (note) {
        pickup.statusHistory.push({
          status: pickup.status,
          note,
          updatedBy: actorId,
          timestamp: new Date(),
        });
      }
      await pickup.save();
      await notifyPickup(
        pickup,
        "Pickup Assigned",
        `Pickup for ${pickup.preferredDate.toDateString()} has been assigned to ${moderator.name}.`,
        "info",
        [moderator._id.toString()]
      );
    } else if (action === "unassign") {
      if (!staff) {
        return errorResponse({ status: 403, message: "Staff access required", req });
      }
      pickup.moderator = null;
      pickup.assignedBy = null;
      pickup.assignedAt = null;
      if (pickup.status === "scheduled") pushStatus("pending", note || "Pickup unassigned");
      await pickup.save();
      await notifyPickup(
        pickup,
        "Pickup Reopened",
        "Your pickup is waiting for a courier assignment.",
        "info"
      );
    } else if (action === "status" || action === "complete" || action === "fail") {
      if (!staff) {
        return errorResponse({ status: 403, message: "Staff access required", req });
      }

      const requested =
        action === "complete"
          ? "completed"
          : action === "fail"
            ? "failed"
            : String(body.status || "").trim();

      if (!PICKUP_STATUSES.includes(requested as PickupStatus)) {
        return errorResponse({ status: 400, message: "Invalid pickup status", req });
      }
      if (requested === "pending" && !staff) {
        return errorResponse({ status: 403, message: "Only staff can reopen a pickup", req });
      }

      pushStatus(requested as PickupStatus);
      if (staff && !pickup.moderator) {
        pickup.moderator = actorId;
        pickup.assignedBy = actorId;
        pickup.assignedAt = new Date();
      }
      if (body.cost !== undefined) {
        pickup.cost = Math.max(0, Number(body.cost) || 0);
      }
      if (body.packageCount !== undefined) {
        pickup.packageCount = Math.max(1, Math.min(1000, Number(body.packageCount) || 1));
      }
      if (body.packageDetails !== undefined) {
        pickup.packageDetails = String(body.packageDetails).slice(0, 500);
      }
      if (requested === "completed") pickup.completedAt = new Date();
      await pickup.save();

      const statusLabel = requested.replace(/-/g, " ");
      await notifyPickup(
        pickup,
        `Pickup ${statusLabel}`,
        `Your pickup on ${pickup.preferredDate.toDateString()} is now ${statusLabel}.`,
        requested === "completed"
          ? "success"
          : requested === "failed" || requested === "cancelled"
            ? "warning"
            : "info"
      );
    } else if (action === "cancel") {
      if (!staff && !["pending", "scheduled"].includes(pickup.status)) {
        return errorResponse({
          status: 400,
          message: "This pickup can no longer be cancelled",
          req,
        });
      }
      pushStatus("cancelled", note || "Cancelled by customer");
      await pickup.save();
      await notifyPickup(
        pickup,
        "Pickup Cancelled",
        `Your pickup on ${pickup.preferredDate.toDateString()} has been cancelled.`,
        "warning"
      );
    } else if (action === "update") {
      if (!staff && !["pending", "scheduled"].includes(pickup.status)) {
        return errorResponse({ status: 400, message: "This pickup can no longer be changed", req });
      }
      if (body.preferredDate !== undefined) {
        const date = new Date(body.preferredDate);
        if (Number.isNaN(date.getTime()) || date.getTime() < Date.now() - 60 * 60 * 1000) {
          return errorResponse({ status: 400, message: "Invalid preferred date", req });
        }
        pickup.preferredDate = date;
      }
      if (body.preferredTimeSlot !== undefined) {
        pickup.preferredTimeSlot = String(body.preferredTimeSlot).slice(0, 50);
      }
      if (body.notes !== undefined) pickup.notes = String(body.notes).slice(0, 1000);
      if (body.packageCount !== undefined) {
        pickup.packageCount = Math.max(1, Math.min(1000, Number(body.packageCount) || 1));
      }
      if (body.packageDetails !== undefined) {
        pickup.packageDetails = String(body.packageDetails).slice(0, 500);
      }
      if (body.cost !== undefined && staff) {
        pickup.cost = Math.max(0, Number(body.cost) || 0);
      }
      if (body.location !== undefined) {
        const coordinates = validCoordinates(body.location);
        if (!coordinates) {
          return errorResponse({ status: 400, message: "Invalid location coordinates", req });
        }
        pickup.location = { type: "Point", coordinates };
        pickup.locationLabel = String(body.locationLabel || "").slice(0, 500);
        pickup.locationAccuracy = Number(body.locationAccuracy) || 0;
        pickup.locationCapturedAt = new Date();
      }
      await pickup.save();
    } else {
      return errorResponse({
        status: 400,
        message:
          "Invalid action. Use assign, unassign, status, complete, fail, cancel or update.",
        req,
      });
    }

    const updated = await Pickup.findById(pickup._id)
      .populate("user", "name email phone role avatar")
      .populate("moderator", "name email phone role avatar")
      .populate("assignedBy", "name email role")
      .populate("address")
      .lean();

    return successResponse({
      status: 200,
      message: "Pickup updated successfully",
      data: updated,
      req,
    });
  } catch (error: unknown) {
    console.error("Pickup PATCH error:", error);
    const message = error instanceof Error ? error.message : "Failed to update pickup";
    return errorResponse({ status: 500, message, error, req });
  }
});

// PUT: backwards-compatible staff update used by the web dashboard.
export const PUT = createAuthHandler(async ({ req, user }) => {
  try {
    await connectDB();
    const pickupId = pickupIdFrom(req);
    if (!Types.ObjectId.isValid(pickupId)) {
      return errorResponse({ status: 400, message: "Invalid pickup ID", req });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const body = (await req.json().catch(() => ({}))) as any;
    const staff = isStaffRole(user?.role);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const query: any = { _id: new Types.ObjectId(pickupId) };
    if (!staff) query.user = new Types.ObjectId(user!.id);

    const pickup = await Pickup.findOne(query);
    if (!pickup) {
      return errorResponse({ status: 404, message: "Pickup not found or access denied", req });
    }

    if (!staff && !["pending", "scheduled"].includes(pickup.status)) {
      return errorResponse({ status: 400, message: "This pickup can no longer be changed", req });
    }

    const previousStatus = pickup.status;

    if (body.preferredDate !== undefined) {
      const date = new Date(body.preferredDate);
      if (Number.isNaN(date.getTime())) {
        return errorResponse({ status: 400, message: "Invalid preferred date", req });
      }
      pickup.preferredDate = date;
    }
    if (body.preferredTimeSlot !== undefined) {
      pickup.preferredTimeSlot = String(body.preferredTimeSlot).slice(0, 50);
    }
    if (body.notes !== undefined) pickup.notes = String(body.notes).slice(0, 1000);
    if (body.packageCount !== undefined) {
      pickup.packageCount = Math.max(1, Math.min(1000, Number(body.packageCount) || 1));
    }
    if (body.packageDetails !== undefined) {
      pickup.packageDetails = String(body.packageDetails).slice(0, 500);
    }
    if (body.cost !== undefined && staff) {
      pickup.cost = Math.max(0, Number(body.cost) || 0);
    }
    if (body.location !== undefined) {
      const coordinates = validCoordinates(body.location);
      if (!coordinates) {
        return errorResponse({ status: 400, message: "Invalid location coordinates", req });
      }
      pickup.location = { type: "Point", coordinates };
      pickup.locationLabel = String(body.locationLabel || "").slice(0, 500);
      pickup.locationAccuracy = Number(body.locationAccuracy) || 0;
      pickup.locationCapturedAt = new Date();
    }

    if (body.status !== undefined) {
      if (!staff && body.status !== "cancelled") {
        return errorResponse({ status: 403, message: "Staff access required", req });
      }
      if (!PICKUP_STATUSES.includes(body.status)) {
        return errorResponse({ status: 400, message: "Invalid pickup status", req });
      }
      if (pickup.status !== body.status) {
        pickup.status = body.status;
        pickup.statusHistory.push({
          status: body.status,
          note: typeof body.note === "string" ? body.note.slice(0, 500) : "Status updated",
          updatedBy: new Types.ObjectId(user!.id),
          timestamp: new Date(),
        });
        if (staff) {
          pickup.moderator = pickup.moderator || new Types.ObjectId(user!.id);
          pickup.assignedBy = pickup.assignedBy || new Types.ObjectId(user!.id);
          pickup.assignedAt = pickup.assignedAt || new Date();
        }
        if (body.status === "completed") pickup.completedAt = new Date();
      }
    }

    await pickup.save();

    if (body.status !== undefined && body.status !== previousStatus) {
      await notifyPickup(
        pickup,
        `Pickup ${String(body.status).replace(/-/g, " ")}`,
        `Your pickup on ${pickup.preferredDate.toDateString()} is now ${String(body.status).replace(/-/g, " ")}.`,
        body.status === "completed" ? "success" : "info"
      );
    }

    const updated = await Pickup.findById(pickup._id)
      .populate("user", "name email phone role avatar")
      .populate("moderator", "name email phone role avatar")
      .populate("assignedBy", "name email role")
      .populate("address")
      .lean();

    return successResponse({
      status: 200,
      message: "Pickup updated successfully",
      data: updated,
      req,
    });
  } catch (error: unknown) {
    console.error("Pickup PUT error:", error);
    const message = error instanceof Error ? error.message : "Failed to update pickup";
    return errorResponse({ status: 500, message, error, req });
  }
});

// DELETE: admin-only.
export const DELETE = createAdminHandler(async ({ req, user }) => {
  try {
    await connectDB();
    const pickupId = pickupIdFrom(req);
    if (!Types.ObjectId.isValid(pickupId)) {
      return errorResponse({ status: 400, message: "Invalid pickup ID", req });
    }

    const deletedPickup = await Pickup.findByIdAndDelete(pickupId)
      .populate("user", "name email phone")
      .lean();
    if (!deletedPickup) {
      return errorResponse({ status: 404, message: "Pickup not found", req });
    }

    return successResponse({
      status: 200,
      message: "Pickup deleted successfully",
      data: {
        deletedPickupId: pickupId,
        userInfo: (deletedPickup as unknown as { user?: unknown }).user,
        deletedBy: { userId: user?.id, role: user?.role, name: user?.name },
        deletedAt: new Date().toISOString(),
      },
      req,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to delete pickup";
    return errorResponse({ status: 500, message, error, req });
  }
});
