import { redirect } from "next/navigation";
import AdminReturnsClient from "@/components/admin/AdminReturnsClient";
import { serverApiSafe } from "@/lib/server-api";
import type { ReturnView } from "@/lib/commerce-types";

export const metadata = { title: "Returns — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminReturnsPage({
  searchParams,
}: {
  searchParams: Promise<{ orderId?: string }>;
}) {
  const sp = await searchParams;
  const orderId = sp.orderId?.trim() || undefined;
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/returns");
  const perms = me.data.permissions;
  if (
    !perms.some((p) =>
      ["orders:manage", "orders:view", "refunds:manage", "support:manage"].includes(p),
    )
  ) {
    redirect("/admin?denied=returns");
  }

  const qs = orderId ? `?orderId=${encodeURIComponent(orderId)}` : "";
  const result = await serverApiSafe<ReturnView[]>(`/api/admin/returns${qs}`);
  if (!result.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Returns</h1>
        <p className="mt-2 text-sm text-red-700">{result.message}</p>
      </div>
    );
  }
  return <AdminReturnsClient initial={result.data} initialOrderId={orderId} />;
}
