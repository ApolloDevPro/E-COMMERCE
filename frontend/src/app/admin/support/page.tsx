import { redirect } from "next/navigation";
import AdminSupportClient from "@/components/admin/AdminSupportClient";
import { serverApiSafe } from "@/lib/server-api";
import type { Paginated, SupportTicketView } from "@/lib/commerce-types";

export const metadata = { title: "Support tickets — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminSupportPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/support");
  if (!me.data.permissions.includes("support:manage")) redirect("/admin?denied=support");
  const result = await serverApiSafe<Paginated<SupportTicketView>>(
    "/api/admin/support/tickets?pageSize=25",
  );
  if (!result.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Support tickets</h1>
        <p className="mt-2 text-sm text-red-700">{result.message}</p>
      </div>
    );
  }
  return <AdminSupportClient initial={result.data} />;
}
