/**
 * Role model shared by the web app and the API.
 *
 * Hierarchy (highest first):
 *   super_admin > admin > moderator > user
 *
 * `super_admin` is a superset of `admin`: every admin-only capability is also
 * available to a super admin. Keep the checks below as the single source of
 * truth instead of comparing role strings by hand.
 */

export type AppRole = "user" | "moderator" | "admin" | "super_admin";

export const ALL_ROLES: AppRole[] = [
  "user",
  "moderator",
  "admin",
  "super_admin",
];

/** Moderation/operations access (admin, super admin and moderator). */
export const STAFF_ROLES: AppRole[] = ["moderator", "admin", "super_admin"];

/** Administrative access (admin and super admin). */
export const ADMIN_ROLES: AppRole[] = ["admin", "super_admin"];

/** Full-privilege access. */
export const SUPER_ADMIN_ROLES: AppRole[] = ["super_admin"];

export function isAppRole(value: unknown): value is AppRole {
  return typeof value === "string" && ALL_ROLES.includes(value as AppRole);
}

export function isStaffRole(role?: string | null): boolean {
  return typeof role === "string" && STAFF_ROLES.includes(role as AppRole);
}

export function isAdminRole(role?: string | null): boolean {
  return typeof role === "string" && ADMIN_ROLES.includes(role as AppRole);
}

export function isSuperAdminRole(role?: string | null): boolean {
  return role === "super_admin";
}

/** Higher number = more privileges. */
export function roleRank(role?: string | null): number {
  switch (role) {
    case "super_admin":
      return 4;
    case "admin":
      return 3;
    case "moderator":
      return 2;
    case "user":
      return 1;
    default:
      return 0;
  }
}

export function canAccessRole(
  role: string | null | undefined,
  allowedRoles: readonly string[]
): boolean {
  if (!role) return false;
  if (allowedRoles.includes(role)) return true;
  // A super admin implicitly passes every admin/moderator/user gate.
  return role === "super_admin" && allowedRoles.length > 0;
}

/** Human-friendly label used by clients. */
export function roleLabel(role?: string | null): string {
  switch (role) {
    case "super_admin":
      return "Super Admin";
    case "admin":
      return "Admin";
    case "moderator":
      return "Moderator";
    default:
      return "Customer";
  }
}
