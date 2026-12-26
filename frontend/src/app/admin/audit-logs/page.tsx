import { redirect } from "next/navigation";
import AdminAuditLogsClient, {
  type AuditLogResponse,
} from "@/components/admin/AdminAuditLogsClient";
import { ServerApiError, serverApi, serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Audit Logs — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminAuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/audit-logs");
  if (!me.data.permissions.includes("users:manage")) redirect("/admin?denied=audit-logs");

  const params = await searchParams;
  const page = params.page ?? "1";
  const q = (params.q ?? "").trim();
  const entityType = (params.entityType ?? "").trim();
  const from = (params.from ?? "").trim();
  const to = (params.to ?? "").trim();

  const qs = new URLSearchParams({
    page,
    pageSize: "30",
    ...(q ? { q } : {}),
    ...(entityType ? { entityType } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  }).toString();

  let data: AuditLogResponse;
  try {
    data = await serverApi<AuditLogResponse>(`/api/admin/audit-logs?${qs}`);
  } catch (error) {
    if (error instanceof ServerApiError && (error.status === 401 || error.status === 403)) {
      redirect("/login?next=/admin/audit-logs");
    }
    throw error;
  }

  return (
    <AdminAuditLogsClient data={data} q={q} entityType={entityType} from={from} to={to} />
  );
}
