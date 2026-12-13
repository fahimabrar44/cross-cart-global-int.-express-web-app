import type { AppRole } from "@/lib/roles";

// Core User and Authentication Types
export interface User {
  id: string;
  _id?: string;
  name: string;
  email: string;
  phone: string;
  role: AppRole;
  avatar?: string | null;
  isVerified: boolean;
  isActive: boolean;
  lastLogin?: string;
  createdAt?: string;
  updatedAt?: string;
  nid?: {
    front?: string | null;
    back?: string | null;
    verified?: boolean;
  };
  preferences?: {
    notifications?: { email?: boolean; sms?: boolean; push?: boolean };
    privacy?: { profileVisibility?: "public" | "private"; dataSharing?: boolean };
  };
  referralCode?: string | null;
  referredBy?: string | null;
  referralRewards?: number;
  loginAttempts?: number;
  lockUntil?: string | null;
  registrationIP?: string | null;
  profileCompletion?: {
    basicInfo?: boolean;
    contactVerified?: boolean;
    identityVerified?: boolean;
    percentage?: number;
  };
  emailVerification?: {
    attempts?: number;
    expires?: string | null;
  };
  passwordReset?: {
    attempts?: number;
    expires?: string | null;
  };
}


export interface CreateUserData {
  name: string;
  email: string;
  phone: string;
  role: AppRole;
  password: string;
  isActive: boolean;
  isVerified: boolean;
}

export interface UpdateUserData {
  name?: string;
  email?: string;
  phone?: string;
  role?: AppRole;
  password?: string;
  isActive?: boolean;
  isVerified?: boolean;
  avatar?: string | null;
  preferences?: {
    notifications?: { email?: boolean; sms?: boolean; push?: boolean };
    privacy?: { profileVisibility?: "public" | "private"; dataSharing?: boolean };
  };
  nid?: {
    front?: string | null;
    back?: string | null;
    verified?: boolean;
  };
  referralCode?: string | null;
  referredBy?: string | null;
  referralRewards?: number;
  loginAttempts?: number;
  lockUntil?: string | null;
  profileCompletion?: {
    basicInfo?: boolean;
    contactVerified?: boolean;
    identityVerified?: boolean;
    percentage?: number;
  };
  emailVerification?: {
    attempts?: number;
    expires?: string | null;
  };
  registrationIP?: string | null;
}

export interface CreateCountryData {
  name: string;
  code: string;
  phoneCode?: string;
  flagUrl?: string;
  timezone?: string;
  zone?: string;
  isActive: boolean;
}

export type UpdateCountryData = Partial<CreateCountryData>;

// Reusable item / product catalog
export interface Item {
  _id: string;
  name: string;
  /** Customs HS (Harmonized System) classification code. */
  hsCode?: string | null;
  defaultPrice: number;
  unit: string;
  description?: string | null;
  isActive: boolean;
  deactivatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateItemData {
  name: string;
  hsCode?: string;
  defaultPrice?: number;
  unit?: string;
  description?: string;
  isActive?: boolean;
}

export type UpdateItemData = Partial<CreateItemData>;

export interface ContactPerson {
  name: string;
  phone: string;
  email?: string;
}

export interface UserAddress {
  _id: string;
  label: string;
  isDefault: boolean;
  state: string;
  city: string;
  country: Country;
  zipCode?: string;
  phone?: string;
  contactPerson?: ContactPerson;
  // Add any other address properties you might have
}

// Order Related Types
export interface Address {
  street: string;
  city: string;
  state?: string;
  country: string;
  zipCode?: string;
  landmark?: string;
}

export interface ContactInfo {
  name: string;
  phone: string;
  email?: string;
  address: Address;
}

export interface ParcelItem {
  name: string;
  /** Customs HS (Harmonized System) classification code. */
  hsCode?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  weight?: number;
  description?: string;
}

export interface Payment {
  pType: "cash-on-delivery" | "prepaid" | "credit-card" | "bank-transfer";
  pAmount: number;
  pOfferDiscount: number;
  pExtraCharge: number;
  pDiscount: number;
  pReceived: number;
  pRefunded: number;
  status?: "pending" | "completed" | "failed" | "refunded";
}

export interface CreateOrderData {
  parcel: {
    from: string; // Country ID
    to: string; // Country ID
    weight: number;
    dimensions?: {
      length?: number;
      width?: number;
      height?: number;
    };
    packagingType?: string;
    boxCount?: number;
    orderType: "document" | "parcel" | "e-commerce";
    priority: "normal" | "express" | "super-express" | "tax-paid";
    customerNote?: string;

    sender: {
      name: string;
      phone: string;
      email?: string;
      address: {
        address: string;
        city: string;
        zipCode?: string;
        country: string; // Country ID
      };
    };

    receiver: {
      name: string;
      phone: string;
      email?: string;
      address: {
        address: string;
        city: string;
        zipCode?: string;
        country: string; // Country ID
      };
    };

    item?: ParcelItem[];
  };
}

export interface Parcel {
  from: string;
  to: string;
  weight: number;
  packagingType?: string;
  boxCount?: number;
  dimensions?: {
    length?: number;
    width?: number;
    height?: number;
  };
  orderType: "standard" | "express" | "overnight" | "international";
  priority: "low" | "normal" | "high" | "urgent";
  description?: string;
  customerNote?: string;
  sender: ContactInfo;
  receiver: ContactInfo;
  item?: ParcelItem[];
  insurance?: {
    enabled: boolean;
    declaredValue: number;
    charge: number;
  };
  couponCode?: string;
  couponDiscount?: number;
}

export interface OrderAssignment {
  rider: string | null;
  assignedBy: string | null;
  assignedAt: string | null;
}

export interface OrderHandover {
  company: string;
  tracking: string;
  payment: number;
}

export interface Order {
  _id: string;
  trackId: string;
  awb?: string;
  orderDate: string;
  parcel: Parcel;
  payment: Payment;
  assignment?: OrderAssignment;
  handover_by?: OrderHandover;
  status:
    | "pending"
    | "confirmed"
    | "processing"
    | "shipped"
    | "delivered"
    | "cancelled"
    | "returned";
  estimatedDelivery?: string;
  actualDelivery?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

// Pickup Types
export interface Pickup {
  _id: string;
  orderId?: string;
  trackId?: string;
  scheduledDate: string;
  scheduledTime: string;
  actualPickupDate?: string;
  status:
    | "scheduled"
    | "confirmed"
    | "in-progress"
    | "completed"
    | "failed"
    | "cancelled";
  address: Address;
  contactPerson: {
    name: string;
    phone: string;
    email?: string;
  };
  instructions?: string;
  driverNotes?: string;
  createdAt: string;
  updatedAt: string;
}

// Review Types
export interface Review {
  _id: string;
  user: string | User;
  rating: number; // 1-5
  comment: string;
  orderId?: string;
  serviceType?: "delivery" | "pickup" | "customer-service" | "overall";
  isVerified: boolean;
  isFeatured: boolean;
  helpfulCount: number;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  updatedAt: string;
}

// Notification Types
export interface Notification {
  _id: string;
  userId?: string;
  title: string;
  message: string;
  type: "info" | "success" | "warning" | "error";
  category: "order" | "pickup" | "system" | "promotion" | "announcement";
  priority: "low" | "normal" | "high" | "urgent";
  isRead: boolean;
  channels: ("inapp" | "email" | "sms" | "push")[];
  actionUrl?: string;
  actionText?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data?: Record<string, any>;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

// Content Types
export interface BlogPost {
  _id: string;
  title: string;
  slug: string;
  content: string;
  excerpt?: string;
  author: string | User;
  category: string;
  tags: string[];
  featuredImage?: string;
  status: "draft" | "published" | "archived";
  publishedAt?: string;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Contact {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  category: "general" | "support" | "complaint" | "suggestion" | "partnership";
  priority: "low" | "normal" | "high";
  status: "new" | "in-progress" | "resolved" | "closed";
  assignedTo?: string;
  response?: string;
  createdAt: string;
  updatedAt: string;
}

// Offer Types
export interface Offer {
  _id: string;
  title: string;
  description: string;
  code?: string;
  type: "discount" | "free-shipping" | "cashback" | "bogo";
  value: number; // percentage or fixed amount
  isPercentage: boolean;
  minOrderValue?: number;
  maxDiscount?: number;
  validFrom: string;
  validTo: string;
  usageLimit?: number;
  usageCount: number;
  applicableServices: string[];
  status: "active" | "inactive" | "expired";
  createdAt: string;
  updatedAt: string;
}

// Price/Rate Chart Types
export interface Country {
  _id: string;
  name: string;
  code: string; // ISO country code
  phoneCode?: string | null;
  flagUrl?: string | null;
  timezone?: string | null;
  zone?: string | null; // Optional region label, e.g. "South Asia"
  isActive: boolean;
  deactivatedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Zone {
  _id: string;
  name: string;
  code?: string;
  // The list endpoint populates this field, so entries can be documents.
  countryIds: Array<string | Country>;
  countries?: Country[];
  description?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PriceChart {
  _id?: string;
  from: string | Country;
  to: string | Zone;
  rate: {
    name: string;
    profitPercentage: number;
    gift: number;
    fuel: number;
    price: Record<string, number>; // each weight mapped to a number
    serviceDetails?: string[]; // short bullet texts shown under each rate
  }[];
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type WeightPrices = {
  gm500: number;
  gm1000: number;
  gm1500: number;
  gm2000: number;
  gm2500: number;
  gm3000: number;
  gm3500: number;
  gm4000: number;
  gm4500: number;
  gm5000: number;
  gm5500: number;
  kg6to10: number;
  kg11to20: number;
  kg21to30: number;
  kg31to40: number;
  kg41to50: number;
  kg51to80: number;
  kg81to100: number;
  kg101to500: number;
  kg501to1000: number;
};

// Analytics Types
export interface AnalyticsData {
  period: "daily" | "weekly" | "monthly" | "yearly";
  startDate: string;
  endDate: string;
  metrics: Record<string, number | string>;
  trends: {
    label: string;
    value: number;
    change: number;
    changeType: "increase" | "decrease" | "stable";
  }[];
}

export interface DashboardStats {
  totalOrders: number;
  totalRevenue: number;
  totalUsers: number;
  totalDeliveries: number;
  pendingOrders: number;
  completedOrders: number;
  averageRating: number;
  recentOrders: Order[];
  recentUsers: User[];
  popularRoutes: {
    route: string;
    count: number;
  }[];
}

// API Response Types
export interface ApiResponse<T> {
  success: boolean;
  status: number;
  message: string;
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    activeTotal?: number;
    totalPages?: number;
    userRole?: string;
    filteredByRole?: boolean;
  };
  timestamp: string;
  requestId?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// Form and UI Types
export interface FormField {
  name: string;
  label: string;
  type:
    | "text"
    | "email"
    | "tel"
    | "number"
    | "select"
    | "textarea"
    | "date"
    | "datetime-local"
    | "checkbox"
    | "radio";
  placeholder?: string;
  required?: boolean;
  validation?: {
    pattern?: RegExp;
    minLength?: number;
    maxLength?: number;
    min?: number;
    max?: number;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    custom?: (value: any) => string | null;
  };
  options?: { value: string | number; label: string }[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  defaultValue?: any;
}

export interface TableColumn<T> {
  key: keyof T | string;
  header: string;
  sortable?: boolean;
  filterable?: boolean;
  render?: (row: T) => React.ReactNode;
  width?: string;
  className?: string;
}

export interface FilterOption {
  key: string;
  label: string;
  type: "select" | "date" | "text" | "number";
  options?: { value: string; label: string }[];
  multiple?: boolean;
}

// Settings Types
export interface UserSettings {
  profile: {
    name: string;
    email: string;
    phone: string;
    avatar?: string;
    timezone: string;
    language: string;
  };
  notifications: {
    email: boolean;
    sms: boolean;
    push: boolean;
    categories: {
      orders: boolean;
      promotions: boolean;
      updates: boolean;
    };
  };
  privacy: {
    profileVisibility: "public" | "private";
    showEmail: boolean;
    showPhone: boolean;
  };
}

export interface SystemSettings {
  general: {
    siteName: string;
    siteDescription: string;
    contactEmail: string;
    supportPhone: string;
    businessHours: string;
  };
  features: {
    enableRegistration: boolean;
    enableGuestOrders: boolean;
    enableReviews: boolean;
    enableNotifications: boolean;
  };
  integrations: {
    emailProvider: string;
    smsProvider: string;
    paymentGateway: string;
    trackingProvider: string;
  };
}

// Utility Types
export type Role = AppRole;
export type Permission = "create" | "read" | "update" | "delete";
export type EntityType =
  | "orders"
  | "users"
  | "pickups"
  | "reviews"
  | "notifications"
  | "content"
  | "offers"
  | "settings";

export interface RolePermissions {
  [key: string]: Permission[];
}

// Default role permissions
export const DEFAULT_PERMISSIONS: Record<Role, RolePermissions> = {
  super_admin: {
    orders: ["create", "read", "update", "delete"],
    users: ["create", "read", "update", "delete"],
    pickups: ["create", "read", "update", "delete"],
    reviews: ["create", "read", "update", "delete"],
    notifications: ["create", "read", "update", "delete"],
    content: ["create", "read", "update", "delete"],
    offers: ["create", "read", "update", "delete"],
    settings: ["create", "read", "update", "delete"],
    tracks: ["create", "read", "update", "delete"],
    analytics: ["read"],
  },
  admin: {
    orders: ["create", "read", "update", "delete"],
    users: ["create", "read", "update", "delete"],
    pickups: ["create", "read", "update", "delete"],
    reviews: ["create", "read", "update", "delete"],
    notifications: ["create", "read", "update", "delete"],
    content: ["create", "read", "update", "delete"],
    offers: ["create", "read", "update", "delete"],
    settings: ["create", "read", "update", "delete"],

    tracks: ["read", "update", "delete", "create"],
    analytics: ["read"],
  },
  moderator: {
    orders: ["create", "read", "update", "delete"],
    users: ["read", "update"],
    pickups: ["create", "read", "update", "delete"],
    reviews: ["create", "read", "update", "delete"],
    notifications: ["create", "read", "update", "delete"],
    content: ["create", "read", "update", "delete"],
    offers: ["read", "update"],
    settings: ["read", "update"],

    tracks: ["read", "update"],
    analytics: ["read"],
  },
  user: {
    orders: ["create", "read", "update"],
    pickups: ["create", "read", "update"],
    reviews: ["create", "read", "update"],
    notifications: ["read"],
    content: ["read"],
    offers: ["read"],
    tracks: ["read"],
    settings: ["read", "update"],
  },
};

// Utility function to check permissions
export const hasPermission = (
  userRole: Role,
  entity: EntityType,
  permission: Permission
): boolean => {
  const permissions = DEFAULT_PERMISSIONS[userRole]?.[entity] || [];
  return permissions.includes(permission);
};
