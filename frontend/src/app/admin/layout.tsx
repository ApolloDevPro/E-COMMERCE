import { redirect } from "next/navigation";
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
  const navItems: AdminNavItem[] = [
    { href: "/admin", label: "Overview", icon: "overview" },
    ...(perms.includes("catalogue:manage")
      ? ([
          { href: "/admin/products", label: "Products", icon: "products" },
          { href: "/admin/categories", label: "Categories", icon: "categories" },
          { href: "/admin/brands", label: "Brands", icon: "brands" },
          { href: "/admin/coupons", label: "Coupons", icon: "coupons" },
          { href: "/admin/reviews", label: "Reviews", icon: "reviews" },
        ] satisfies AdminNavItem[])
      : []),
    ...(perms.includes("content:manage")
      ? ([{ href: "/admin/banners", label: "Banners", icon: "banners" }] satisfies AdminNavItem[])
      : []),
    ...(perms.includes("users:manage")
      ? ([
          { href: "/admin/users", label: "Users & Roles", icon: "users" },
          { href: "/admin/audit-logs", label: "Audit Logs", icon: "audit" },
        ] satisfies AdminNavItem[])
      : []),
  ];

  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-6">
      <AdminSidebar
        items={navItems}
        adminName={me.data.fullName}
        roles={me.data.roles}
      />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
