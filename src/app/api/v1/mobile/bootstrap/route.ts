import connectDB from "@/config/db";
import { createAuthHandler } from "@/server/common/apiWrapper";
import { errorResponse, successResponse } from "@/server/common/response";
import { Country } from "@/server/models/Country.model";
import { Notification } from "@/server/models/Notification.model";
import { Order } from "@/server/models/Order.model";
import { User } from "@/server/models/User.model";
import { isAdminRole, isStaffRole, isSuperAdminRole } from "@/lib/roles";
import { Types } from "mongoose";

/**
 * GET /api/v1/mobile/bootstrap
 *
 * One lightweight, role-aware payload for the mobile home screen. It replaces
 * four separate round-trips (profile, stats, recent orders, notifications) and
 * keeps the role scoping on the server, so a customer can never see another
 * customer's metrics.
 */
export const GET = createAuthHandler(async ({ req, user }) => {
  try {
    await connectDB();

    if (!user) {
      return errorResponse({ status: 401, message: "Authentication required", req });
    }

    const isStaff = isStaffRole(user.role);
    const isAdmin = isAdminRole(user.role);
    const isSuperAdmin = isSuperAdminRole(user.role);

    // Regular customers only ever see orders they are part of. Match phone
    // variants (E.164 vs local) and email so records created in either format
    // still resolve.
    const orderScope: Record<string, unknown> = {};
    if (!isStaff) {
      const phones = new Set<string>();
      if (user.phone) {
        phones.add(user.phone);
        const digits = user.phone.replace(/\D/g, "");
        if (digits) {
          phones.add(digits);
          if (digits.length >= 10) phones.add(digits.slice(-10));
        }
      }
      const or: Record<string, unknown>[] = [];
      if (phones.size > 0) {
        const values = Array.from(phones);
        or.push({ "parcel.sender.phone": { $in: values } });
        or.push({ "parcel.receiver.phone": { $in: values } });
      }
      if (user.email) {
        or.push({ "parcel.sender.email": user.email });
        or.push({ "parcel.receiver.email": user.email });
      }
      if (or.length > 0) orderScope.$or = or;
      else orderScope._id = { $in: [] };
    }

    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);

    const recentOrdersQuery = Order.find(orderScope)
      .sort({ createdAt: -1 })
      .limit(5)
      .select(
        "trackId status orderDate parcel.from parcel.to parcel.sender.name parcel.receiver.name parcel.priority payment.pReceived"
      )
      .populate([
        { path: "parcel.from", model: Country, select: "name code flagUrl" },
        { path: "parcel.to", model: Country, select: "name code flagUrl" },
      ])
      .lean();

    const profileQuery = User.findById(user.id)
      .select(
        "name email phone role avatar isVerified isActive lastLogin createdAt preferences"
      )
      .lean();

    const unreadQuery = Notification.countDocuments({
      userId: new Types.ObjectId(user.id),
      isRead: false,
    });

    const baseQueries = [recentOrdersQuery, profileQuery, unreadQuery] as const;

    if (isStaff) {
      const [
        recentOrders,
        profile,
        unreadNotifications,
        totalOrders,
        pendingOrders,
        inTransitOrders,
        deliveredOrders,
        todayOrders,
        totalUsers,
        activeUsers,
        revenueAgg,
        recentUsers,
      ] = await Promise.all([
        ...baseQueries,
        Order.countDocuments(),
        Order.countDocuments({ status: { $in: ["pending", "confirmed"] } }),
        Order.countDocuments({
          status: { $in: ["picked-up", "in-transit", "out-for-delivery"] },
        }),
        Order.countDocuments({ status: "delivered" }),
        Order.countDocuments({ createdAt: { $gte: todayStart } }),
        User.countDocuments(),
        User.countDocuments({ isActive: true, isVerified: true }),
        Order.aggregate([
          {
            $group: {
              _id: null,
              revenue: { $sum: { $ifNull: ["$payment.pReceived", 0] } },
            },
          },
        ]),
        User.find({})
          .sort({ createdAt: -1 })
          .limit(4)
          .select("name email phone role avatar isVerified isActive createdAt")
          .lean(),
      ]);

      const revenue = revenueAgg[0]?.revenue ?? 0;

      return successResponse({
        status: 200,
        message: "Mobile bootstrap fetched",
        data: {
          user: profile,
          role: user.role,
          isStaff: true,
          isAdmin,
          isSuperAdmin,
          stats: {
            totalOrders,
            pendingOrders,
            inTransitOrders,
            deliveredOrders,
            todayOrders,
            totalUsers,
            activeUsers,
            revenue,
          },
          recentOrders,
          recentUsers,
          notifications: { unread: unreadNotifications },
          capabilities: {
            canCreateOrders: true,
            canManageOrders: true,
            canManagePickups: true,
            canViewAnalytics: true,
            canManageUsers: true,
            canBroadcastNotifications: isAdmin,
            canManageSettings: isAdmin,
            canManageAdmins: isSuperAdmin,
          },
          generatedAt: now.toISOString(),
        },
        req,
      });
    }

    const [recentOrders, profile, unreadNotifications, totalOrders, pendingOrders, inTransitOrders, deliveredOrders, spentAgg] =
      await Promise.all([
        ...baseQueries,
        Order.countDocuments(orderScope),
        Order.countDocuments({ ...orderScope, status: { $in: ["pending", "confirmed"] } }),
        Order.countDocuments({
          ...orderScope,
          status: { $in: ["picked-up", "in-transit", "out-for-delivery"] },
        }),
        Order.countDocuments({ ...orderScope, status: "delivered" }),
        Order.aggregate([
          { $match: orderScope },
          {
            $group: {
              _id: null,
              spent: { $sum: { $ifNull: ["$payment.pReceived", 0] } },
            },
          },
        ]),
      ]);

    const spent = spentAgg[0]?.spent ?? 0;

    return successResponse({
      status: 200,
      message: "Mobile bootstrap fetched",
      data: {
        user: profile,
        role: user.role,
        isStaff: false,
        isAdmin: false,
        isSuperAdmin: false,
        stats: {
          totalOrders,
          pendingOrders,
          inTransitOrders,
          deliveredOrders,
          totalSpent: spent,
        },
        recentOrders,
        recentUsers: [],
        notifications: { unread: unreadNotifications },
        capabilities: {
          canCreateOrders: true,
          canManageOrders: false,
          canManagePickups: true,
          canViewAnalytics: false,
          canManageUsers: false,
          canBroadcastNotifications: false,
          canManageSettings: false,
          canManageAdmins: false,
        },
        generatedAt: now.toISOString(),
      },
      req,
    });
  } catch (error: unknown) {
    console.error("Mobile bootstrap error:", error);
    return errorResponse({
      status: 500,
      message: "Failed to load the mobile dashboard",
      req,
    });
  }
});
