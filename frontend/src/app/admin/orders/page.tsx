import { redirect } from "next/navigation";
import AdminOrdersClient from "@/components/admin/AdminOrdersClient";
import { serverApiSafe } from "@/lib/server-api";
import type { OrderListResponse } from "@/lib/commerce-types";

export const metadata = { title: "Orders — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/orders");
  if (!me.data.permissions.some((p) => p === "orders:view" || p === "orders:manage")) {
    redirect("/admin?denied=orders");
  }
  const params = await searchParams;
  const initialSearch = (params.q ?? params.search ?? "").trim();
  const initialStatus = (params.status ?? "").trim();
  const initialPaymentStatus = (params.paymentStatus ?? "").trim();
  const qs = new URLSearchParams({
    pageSize: "20",
    ...(initialSearch ? { search: initialSearch } : {}),
    ...(initialStatus ? { status: initialStatus } : {}),
    ...(initialPaymentStatus ? { paymentStatus: initialPaymentStatus } : {}),
  }).toString();

  const result = await serverApiSafe<OrderListResponse>(`/api/admin/orders?${qs}`);
  if (!result.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Orders</h1>
        <p className="mt-2 text-sm text-red-700">{result.message}</p>
      </div>
    );
  }
  return (
    <AdminOrdersClient
      initial={result.data}
      initialSearch={initialSearch}
      initialStatus={initialStatus}
      initialPaymentStatus={initialPaymentStatus}
    />
  );
}
