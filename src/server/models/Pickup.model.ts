import { Document, Schema, Types, model, models } from "mongoose";

export type PickupStatus =
  | "pending"
  | "scheduled"
  | "in-progress"
  | "completed"
  | "failed"
  | "cancelled";

export interface PickupStatusEvent {
  status: PickupStatus;
  note?: string;
  updatedBy?: Types.ObjectId | null;
  timestamp: Date;
}

export interface IPickup extends Document {
  user: Types.ObjectId;
  moderator?: Types.ObjectId | null;
  assignedBy?: Types.ObjectId | null;
  assignedAt?: Date | null;
  address: Types.ObjectId;
  preferredDate: Date;
  preferredTimeSlot?: string;
  status: PickupStatus;
  notes?: string;
  cost?: number;
  packageCount?: number;
  packageDetails?: string;
  location?: {
    type: "Point";
    coordinates: [number, number];
  } | null;
  locationLabel?: string;
  locationAccuracy?: number;
  locationCapturedAt?: Date | null;
  statusHistory: PickupStatusEvent[];
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const pickupStatusSchema = new Schema<PickupStatusEvent>(
  {
    status: {
      type: String,
      enum: ["pending", "scheduled", "in-progress", "completed", "failed", "cancelled"],
      required: true,
    },
    note: { type: String, default: "", maxlength: 500 },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const pickupSchema = new Schema<IPickup>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    moderator: { type: Schema.Types.ObjectId, ref: "User", default: null },
    assignedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    assignedAt: { type: Date, default: null },
    address: { type: Schema.Types.ObjectId, ref: "Address", required: true },
    preferredDate: { type: Date, required: true },
    preferredTimeSlot: { type: String, default: "" },
    status: {
      type: String,
      enum: ["pending", "scheduled", "in-progress", "completed", "failed", "cancelled"],
      default: "pending",
    },
    notes: { type: String, default: "", maxlength: 1000 },
    cost: { type: Number, default: 0, min: 0 },
    packageCount: { type: Number, default: 1, min: 1, max: 1000 },
    packageDetails: { type: String, default: "", maxlength: 500 },
    location: {
      type: {
        type: String,
        enum: ["Point"],
        default: "Point",
      },
      coordinates: {
        type: [Number],
        default: undefined,
      },
      _id: false,
    },
    locationLabel: { type: String, default: "", maxlength: 500 },
    locationAccuracy: { type: Number, default: 0 },
    locationCapturedAt: { type: Date, default: null },
    statusHistory: { type: [pickupStatusSchema], default: [] },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// A pickup may temporarily have no coordinates, so this is a partial index.
pickupSchema.index(
  { location: "2dsphere" },
  { partialFilterExpression: { "location.coordinates": { $exists: true } } }
);
pickupSchema.index({ user: 1, moderator: 1, preferredDate: 1 });
pickupSchema.index({ status: 1, preferredDate: 1 });
pickupSchema.index({ moderator: 1, status: 1 });
pickupSchema.index({ assignedAt: -1 });

// Keep a readable audit trail whenever a pickup is created or moved.
pickupSchema.pre("save", function (next) {
  if (this.isNew && (!this.statusHistory || this.statusHistory.length === 0)) {
    this.statusHistory = [
      {
        status: "pending",
        note: "Pickup request created",
        updatedBy: null,
        timestamp: new Date(),
      },
    ];
  }
  if (this.isModified("status") && !this.isNew) {
    const last = this.statusHistory?.[this.statusHistory.length - 1];
    if (!last || last.status !== this.status) {
      this.statusHistory = this.statusHistory || [];
      this.statusHistory.push({
        status: this.status,
        note: "Status updated",
        updatedBy: null,
        timestamp: new Date(),
      });
    }
  }
  if (this.status === "completed" && !this.completedAt) {
    this.completedAt = new Date();
  }
  next();
});

export const Pickup =
  models.Pickup || model<IPickup>("Pickup", pickupSchema);
