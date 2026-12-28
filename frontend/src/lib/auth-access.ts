export const STAFF_PERMISSIONS = [
  "catalogue:manage",
  "users:manage",
  "roles:manage",
  "content:manage",
  "reports:view",
  "orders:view",
  "orders:manage",
  "payments:manage",
  "inventory:manage",
  "deliveries:manage",
  "refunds:manage",
  "support:manage",
  "settings:manage",
  "sellers:manage",
  "payouts:manage",
] as const;

export function hasStaffAccess(
  user: { status?: string | null; permissions?: readonly string[] | null } | null | undefined,
): boolean {
  if (!user || user.status !== "ACTIVE" || !Array.isArray(user.permissions)) {
    return false;
  }
  return user.permissions.some((p) =>
    (STAFF_PERMISSIONS as readonly string[]).includes(p),
  );
}
