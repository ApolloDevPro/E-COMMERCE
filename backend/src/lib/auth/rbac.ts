import type { RoleCode } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const PERMISSIONS = {
  CATALOGUE_MANAGE: "catalogue:manage",
  USERS_MANAGE: "users:manage",
  ROLES_MANAGE: "roles:manage",
  ORDERS_MANAGE: "orders:manage",
  ORDERS_VIEW: "orders:view",
  INVENTORY_MANAGE: "inventory:manage",
  SUPPORT_MANAGE: "support:manage",
  PAYMENTS_MANAGE: "payments:manage",
  REFUNDS_MANAGE: "refunds:manage",
  REPORTS_VIEW: "reports:view",
  SETTINGS_MANAGE: "settings:manage",
  CONTENT_MANAGE: "content:manage",
  DELIVERIES_MANAGE: "deliveries:manage",
  SELLERS_MANAGE: "sellers:manage",
  PAYOUTS_MANAGE: "payouts:manage",
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_CATALOGUE: Array<{
  code: PermissionCode;
  description: string;
}> = [
  { code: PERMISSIONS.CATALOGUE_MANAGE, description: "Create and maintain products, categories and brands" },
  { code: PERMISSIONS.USERS_MANAGE, description: "View and manage customer accounts" },
  { code: PERMISSIONS.ROLES_MANAGE, description: "Assign roles and permissions to users" },
  { code: PERMISSIONS.ORDERS_MANAGE, description: "Process and update orders" },
  { code: PERMISSIONS.ORDERS_VIEW, description: "View orders across customers" },
  { code: PERMISSIONS.INVENTORY_MANAGE, description: "Maintain stock counts and receipts" },
  { code: PERMISSIONS.SUPPORT_MANAGE, description: "Handle support tickets and disputes" },
  { code: PERMISSIONS.PAYMENTS_MANAGE, description: "Initiate, verify and reconcile payments" },
  { code: PERMISSIONS.REFUNDS_MANAGE, description: "Approve and process refunds" },
  { code: PERMISSIONS.REPORTS_VIEW, description: "View sales and operational reports" },
  { code: PERMISSIONS.SETTINGS_MANAGE, description: "Change store-wide settings" },
  { code: PERMISSIONS.CONTENT_MANAGE, description: "Manage homepage and editorial content" },
  { code: PERMISSIONS.DELIVERIES_MANAGE, description: "Assign riders and update delivery status" },
  { code: PERMISSIONS.SELLERS_MANAGE, description: "Approve sellers, seller products and commission rules" },
  { code: PERMISSIONS.PAYOUTS_MANAGE, description: "Review and process seller payouts" },
];

const ALL: PermissionCode[] = PERMISSION_CATALOGUE.map((p) => p.code);

export const ROLE_DEFINITIONS: Array<{
  code: RoleCode;
  name: string;
  description: string;
  permissions: PermissionCode[];
}> = [
  {
    code: "SUPER_ADMIN",
    name: "Super Administrator",
    description: "Full access to every ShopKart function.",
    permissions: ALL,
  },
  {
    code: "ADMINISTRATOR",
    name: "Administrator",
    description: "Runs the store day to day.",
    permissions: ALL.filter((p) => p !== "roles:manage"),
  },
  {
    code: "CUSTOMER",
    name: "Customer",
    description: "Shops on ShopKart.",
    permissions: [],
  },
  {
    code: "SELLER",
    name: "Seller",
    description: "Manages own products and orders (Release 2 marketplace).",
    permissions: [],
  },
  {
    code: "DELIVERY_PERSONNEL",
    name: "Delivery Personnel",
    description: "Delivers assigned orders and records proof and cash.",
    permissions: ["deliveries:manage"],
  },
  {
    code: "CUSTOMER_SUPPORT_AGENT",
    name: "Customer Support Agent",
    description: "Handles support tickets and disputes.",
    permissions: ["support:manage", "orders:view"],
  },
  {
    code: "FINANCE_OFFICER",
    name: "Finance Officer",
    description: "Reconciles payments and approves refunds and payouts.",
    permissions: [
      "payments:manage",
      "refunds:manage",
      "reports:view",
      "orders:view",
      "payouts:manage",
    ],
  },
  {
    code: "INVENTORY_MANAGER",
    name: "Inventory Manager",
    description: "Maintains stock and receipts.",
    permissions: ["inventory:manage", "catalogue:manage"],
  },
];

export async function syncRbac(): Promise<void> {
  const permissionIds = new Map<string, string>();
  for (const perm of PERMISSION_CATALOGUE) {
    const record = await prisma.permission.upsert({
      where: { code: perm.code },
      update: { description: perm.description },
      create: perm,
    });
    permissionIds.set(perm.code, record.id);
  }

  for (const role of ROLE_DEFINITIONS) {
    const record = await prisma.role.upsert({
      where: { code: role.code },
      update: { name: role.name, description: role.description },
      create: { code: role.code, name: role.name, description: role.description },
    });
    await prisma.rolePermission.deleteMany({
      where: {
        roleId: record.id,
        permission: { code: { notIn: role.permissions } },
      },
    });
    for (const code of role.permissions) {
      const permissionId = permissionIds.get(code);
      if (!permissionId) continue;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: record.id, permissionId } },
        update: {},
        create: { roleId: record.id, permissionId },
      });
    }
  }
}

export type AuthUser = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: string;
  roles: RoleCode[];
  permissions: string[];
};

export async function getAccessProfile(userId: string): Promise<{
  roles: RoleCode[];
  permissions: string[];
}> {
  const userRoles = await prisma.userRole.findMany({
    where: { userId },
    include: {
      role: {
        include: { permissions: { include: { permission: true } } },
      },
    },
  });
  const roles = userRoles.map((ur) => ur.role.code);
  const permissions = Array.from(
    new Set(
      userRoles.flatMap((ur) =>
        ur.role.permissions.map((rp) => rp.permission.code),
      ),
    ),
  );
  return { roles, permissions };
}

export function hasPermission(user: AuthUser, permission: string): boolean {
  return user.permissions.includes(permission);
}
