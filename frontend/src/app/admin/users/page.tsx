import { redirect } from "next/navigation";
import AdminUsersClient, {
  type AdminUserRow,
  type RoleOption,
} from "@/components/admin/AdminUsersClient";
import { ServerApiError, serverApi, serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Users & Roles — Admin" };
export const dynamic = "force-dynamic";

type UsersResponse = {
  users: AdminUserRow[];
  availableRoles: RoleOption[];
};

export default async function AdminUsersPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/users");
  if (!me.data.permissions.includes("users:manage")) redirect("/admin");

  let data: UsersResponse;
  try {
    data = await serverApi<UsersResponse>("/api/admin/users");
  } catch (error) {
    if (error instanceof ServerApiError && (error.status === 401 || error.status === 403)) {
      redirect("/login?next=/admin/users");
    }
    throw error;
  }

  return (
    <AdminUsersClient
      initialUsers={data.users}
      availableRoles={data.availableRoles}
      canManageRoles={me.data.permissions.includes("roles:manage")}
    />
  );
}
