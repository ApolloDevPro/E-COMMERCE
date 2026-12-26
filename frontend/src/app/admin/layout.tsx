import { redirect } from "next/navigation";
import AdminHeader from "@/components/admin/AdminHeader";
import AdminSidebar, { type AdminNavItem } from "@/components/admin/AdminSidebar";
import { serverApiSafe } from "@/lib/server-api";

export const dynamic = "force-dynamic";

type AdminProfile = {
  fullName: string;
  status: string;
  roles: string[];
  permissions: string[];
};

const STAFF_PERMISSIONS = [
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
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const me = await serverApiSafe<AdminProfile>("/api/me");
  if (!me.ok) {
    redirect("/login?next=/admin");
  }
  if (
    me.data.status !== "ACTIVE" ||
    !me.data.permissions.some((p) => STAFF_PERMISSIONS.includes(p))
  ) {
    redirect("/account");
  }

  const perms = me.data.permissions;
  const has = (...needed: string[]) => needed.some((p) => perms.includes(p));
  const navItems: AdminNavItem[] = [
    { href: "/admin", label: "Overview", icon: "overview" },
    ...(has("orders:view", "orders:manage")
      ? ([{ href: "/admin/orders", label: "Orders", icon: "orders" }] satisfies AdminNavItem[])
      : []),
    ...(perms.includes("payments:manage")
      ? ([{ href: "/admin/payments", label: "Payments", icon: "payments" }] satisfies AdminNavItem[])
      : []),
    ...(has("orders:manage", "orders:view", "refunds:manage", "support:manage")
      ? ([{ href: "/admin/returns", label: "Returns", icon: "returns" }] satisfies AdminNavItem[])
      : []),
    ...(perms.includes("refunds:manage")
      ? ([{ href: "/admin/refunds", label: "Refunds", icon: "refunds" }] satisfies AdminNavItem[])
      : []),
    ...(has("deliveries:manage", "orders:view", "orders:manage")
      ? ([{ href: "/admin/shipments", label: "Shipments", icon: "shipments" }] satisfies AdminNavItem[])
      : []),
    ...(perms.includes("deliveries:manage")
      ? ([{ href: "/admin/delivery", label: "Delivery setup", icon: "delivery" }] satisfies AdminNavItem[])
      : []),
    ...(perms.includes("support:manage")
      ? ([{ href: "/admin/support", label: "Support", icon: "support" }] satisfies AdminNavItem[])
      : []),
    ...(perms.includes("inventory:manage")
      ? ([{ href: "/admin/inventory", label: "Inventory", icon: "inventory" }] satisfies AdminNavItem[])
      : []),
    ...(perms.includes("catalogue:manage")
      ? ([
          { href: "/admin/products", label: "Products", icon: "products" },
          { href: "/admin/categories", label: "Categories", icon: "categories" },
          { href: "/admin/brands", label: "Brands", icon: "brands" },
          { href: "/admin/coupons", label: "Coupons", icon: "coupons" },
          { href: "/admin/reviews", label: "Reviews", icon: "reviews" },
        ] satisfies AdminNavItem[])
      : []),
    ...(perms.includes("reports:view")
      ? ([{ href: "/admin/reports", label: "Reports", icon: "reports" }] satisfies AdminNavItem[])
      : []),
    ...(perms.includes("content:manage")
      ? ([
          { href: "/admin/banners", label: "Banners", icon: "banners" },
          { href: "/admin/content", label: "Pages & FAQs", icon: "content" },
        ] satisfies AdminNavItem[])
      : []),
    ...(perms.includes("users:manage")
      ? ([
          { href: "/admin/users", label: "Users & Roles", icon: "users" },
          { href: "/admin/audit-logs", label: "Audit Logs", icon: "audit" },
        ] satisfies AdminNavItem[])
      : []),
    ...(perms.includes("settings:manage")
      ? ([{ href: "/admin/settings", label: "Settings", icon: "settings" }] satisfies AdminNavItem[])
      : []),
  ];

  return (
    <div className="admin-bleed -my-3 flex h-[calc(100vh-1.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-sm">
      <AdminHeader
        items={navItems}
        adminName={me.data.fullName}
        roles={me.data.roles}
        permissions={perms}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row lg:items-stretch">
        <AdminSidebar items={navItems} />
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </div>
      </div>
    </div>
  );
}
