import { redirect } from "next/navigation";
import AdminRolesClient from "@/components/admin/AdminRolesClient";
import { serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Roles & permissions" };
export const dynamic = "force-dynamic";

type RolesResponse = {
  permissions: Array<{ code: string; description: string }>;
  roles: Array<{
    id: string;
    code: string;
    name: string;
    description: string | null;
    userCount: number;
    permissions: string[];
  }>;
};

export default async function AdminRolesPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/roles");
  if (!me.data.permissions.includes("roles:manage")) redirect("/admin?denied=roles");
  const result = await serverApiSafe<RolesResponse>("/api/admin/roles");
  if (!result.ok) {
    return (
      <div className="card p-6">
        <h1 className="text-xl font-bold text-slate-900">Roles &amp; permissions</h1>
        <p className="mt-2 text-sm text-red-700">{result.message}</p>
      </div>
    );
  }
  return <AdminRolesClient initialRoles={result.data.roles} permissions={result.data.permissions} />;
}
