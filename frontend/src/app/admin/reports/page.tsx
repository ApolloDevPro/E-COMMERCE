import { redirect } from "next/navigation";
import AdminReportsClient from "@/components/admin/AdminReportsClient";
import { serverApiSafe } from "@/lib/server-api";
import type { ReportData } from "@/lib/commerce-types";

export const metadata = { title: "Reports — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/reports");
  if (!me.data.permissions.includes("reports:view")) redirect("/admin?denied=reports");

  const result = await serverApiSafe<ReportData>("/api/admin/reports");
  if (!result.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Reports</h1>
        <p className="mt-2 text-sm text-red-700">{result.message}</p>
      </div>
    );
  }
  return (
    <AdminReportsClient
      initial={result.data}
      initialFrom={result.data.range.fromDate}
      initialTo={result.data.range.toDate}
    />
  );
}
