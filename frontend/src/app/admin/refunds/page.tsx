import { redirect } from "next/navigation";
import AdminRefundsClient from "@/components/admin/AdminRefundsClient";
import { serverApiSafe } from "@/lib/server-api";
import type { RefundAdminView } from "@/lib/commerce-types";

export const metadata = { title: "Refunds — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminRefundsPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/refunds");
  if (!me.data.permissions.includes("refunds:manage")) redirect("/admin?denied=refunds");
  const result = await serverApiSafe<RefundAdminView[]>("/api/admin/refunds");
  if (!result.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Refunds</h1>
        <p className="mt-2 text-sm text-red-700">{result.message}</p>
      </div>
    );
  }
  return <AdminRefundsClient initial={result.data} />;
}
