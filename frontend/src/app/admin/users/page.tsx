import { redirect } from "next/navigation";
import AdminUsersClient, {
  type AdminUserRow,
  type RoleOption,
  type UsersPagination,
} from "@/components/admin/AdminUsersClient";
import { ServerApiError, serverApi, serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Users & Roles — Admin" };
export const dynamic = "force-dynamic";

type UsersResponse = {
  users: AdminUserRow[];
  availableRoles: RoleOption[];
  pagination: UsersPagination;
};

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/users");
  if (!me.data.permissions.includes("users:manage")) redirect("/admin?denied=users");

  const params = await searchParams;
  const qs = new URLSearchParams({
    page: params.page ?? "1",
    pageSize: "25",
    ...(params.q ? { q: params.q } : {}),
    ...(params.status ? { status: params.status } : {}),
    ...(params.role ? { role: params.role } : {}),
  }).toString();

  let data: UsersResponse;
  try {
    data = await serverApi<UsersResponse>(`/api/admin/users?${qs}`);
  } catch (error) {
    if (error instanceof ServerApiError && (error.status === 401 || error.status === 403)) {
      redirect("/login?next=/admin/users");
    }
    throw error;
  }

  return (
    <AdminUsersClient
      initialUsers={data.users}
      initialPagination={data.pagination}
      availableRoles={data.availableRoles}
      canManageRoles={me.data.permissions.includes("roles:manage")}
      initialSearch={params.q ?? ""}
      initialStatus={params.status ?? ""}
      initialRole={params.role ?? ""}
    />
  );
}
