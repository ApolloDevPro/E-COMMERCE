import { redirect } from "next/navigation";
import AdminOrdersClient from "@/components/admin/AdminOrdersClient";
import { serverApiSafe } from "@/lib/server-api";
import type { OrderListResponse } from "@/lib/commerce-types";

export const metadata = { title: "Orders — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/orders");
  if (!me.data.permissions.some((p) => p === "orders:view" || p === "orders:manage")) {
    redirect("/admin");
  }
  const result = await serverApiSafe<OrderListResponse>("/api/admin/orders?pageSize=20");
  if (!result.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Orders</h1>
        <p className="mt-2 text-sm text-red-700">{result.message}</p>
      </div>
    );
  }
  return <AdminOrdersClient initial={result.data} />;
}
