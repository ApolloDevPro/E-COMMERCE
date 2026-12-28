import { redirect } from "next/navigation";
import AdminSellersClient from "@/components/admin/AdminSellersClient";
import { serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Marketplace sellers - Admin" };
export const dynamic = "force-dynamic";

const REQUIRED_PERMISSIONS = ["sellers:manage", "catalogue:manage", "payouts:manage"];

export default async function AdminSellersPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/sellers");
  const permissions = me.data.permissions;
  if (!REQUIRED_PERMISSIONS.some((permission) => permissions.includes(permission))) {
    redirect("/admin?denied=sellers");
  }
  return <AdminSellersClient permissions={permissions} />;
}
