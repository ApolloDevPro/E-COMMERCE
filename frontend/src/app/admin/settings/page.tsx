import { redirect } from "next/navigation";
import AdminSettingsClient, { type StoreSettings } from "@/components/admin/AdminSettingsClient";
import { serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Store settings — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/settings");
  if (!me.data.permissions.includes("settings:manage")) redirect("/admin?denied=settings");
  const result = await serverApiSafe<StoreSettings>("/api/admin/settings");
  if (!result.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Store settings</h1>
        <p className="mt-2 text-sm text-red-700">{result.message}</p>
      </div>
    );
  }
  return <AdminSettingsClient initial={result.data} />;
}
