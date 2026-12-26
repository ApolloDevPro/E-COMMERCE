import { redirect } from "next/navigation";
import AdminPaymentsClient, { type AdminPaymentRow } from "@/components/admin/AdminPaymentsClient";
import { serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Payments — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminPaymentsPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/payments");
  if (!me.data.permissions.includes("payments:manage")) redirect("/admin?denied=payments");
  const result = await serverApiSafe<AdminPaymentRow[]>("/api/admin/payments");
  if (!result.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Payments</h1>
        <p className="mt-2 text-sm text-red-700">{result.message}</p>
      </div>
    );
  }
  return <AdminPaymentsClient initial={result.data} />;
}
