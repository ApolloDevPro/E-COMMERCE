import Link from "next/link";
import { redirect } from "next/navigation";
import AdminOrderDetailClient from "@/components/admin/AdminOrderDetailClient";
import { serverApiSafe } from "@/lib/server-api";
import type { OrderView, RiderAdmin } from "@/lib/commerce-types";

export const metadata = { title: "Order details — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect(`/login?next=/admin/orders/${id}`);
  if (!me.data.permissions.some((p) => p === "orders:view" || p === "orders:manage")) {
    redirect("/admin");
  }

  const [orderResult, ridersResult] = await Promise.all([
    serverApiSafe<OrderView>(`/api/admin/orders/${id}`),
    serverApiSafe<RiderAdmin[]>("/api/admin/delivery/riders?activeOnly=true"),
  ]);

  if (!orderResult.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Order</h1>
        <p className="mt-2 text-sm text-red-700">{orderResult.message}</p>
        <Link href="/admin/orders" className="btn-secondary mt-4 text-sm">
          Back to orders
        </Link>
      </div>
    );
  }

  return (
    <AdminOrderDetailClient
      initial={orderResult.data}
      riders={ridersResult.ok ? ridersResult.data : []}
    />
  );
}
