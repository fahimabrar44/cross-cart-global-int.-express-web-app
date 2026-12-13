import { Schema, model, models, Document } from "mongoose";

export type NotificationType = "success" | "error" | "info" | "warning";
export type NotificationCategory =
  | "account"
  | "order"
  | "payment"
  | "pickup"
  | "system"
  | "security"
  | "promotion"
  | "announcement"
  | "marketing";
export type NotificationChannel = "email" | "sms" | "inapp" | "push";

export interface INotification extends Document {
  userId: Schema.Types.ObjectId;
  title: string;
  message: string;
  type: NotificationType;
  category: NotificationCategory;
  channels: NotificationChannel[];
  priority: "low" | "normal" | "high" | "urgent";
  isRead: boolean;
  actionUrl?: string;
  actionText?: string;
  data?: Record<string, unknown>;
  sentAt: Date;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    type: {
      type: String,
      enum: ["success", "error", "info", "warning"],
      default: "info",
    },
    category: {
      type: String,
      enum: [
        "account",
        "order",
        "payment",
        "pickup",
        "system",
        "security",
        "promotion",
        "announcement",
        "marketing",
      ],
      default: "system",
    },
    channels: {
      type: [String],
      enum: ["email", "sms", "inapp", "push"],
      default: ["inapp"],
    },
    priority: {
      type: String,
      enum: ["low", "normal", "high", "urgent"],
      default: "normal",
    },
    isRead: { type: Boolean, default: false },
    actionUrl: { type: String, default: "" },
    actionText: { type: String, default: "" },
    data: { type: Schema.Types.Mixed, default: {} },
    sentAt: { type: Date, default: Date.now },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true }
);

// Indexes for faster queries
notificationSchema.index({ userId: 1, isRead: 1 });
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ category: 1, createdAt: -1 });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Notification =
  models.Notification ||
  model<INotification>("Notification", notificationSchema);
