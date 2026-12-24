import Link from "next/link";
import { redirect } from "next/navigation";
import { formatDate } from "@/lib/format";
import { ServerApiError, serverApi, serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Audit Logs — Admin" };
export const dynamic = "force-dynamic";

type AuditLogResponse = {
  logs: Array<{
    id: string;
    action: string;
    entityType: string | null;
    entityId: string | null;
    metadata: Record<string, unknown> | null;
    ipAddress: string | null;
    occurredAt: string;
    actor: { id: string; fullName: string; email: string | null } | null;
  }>;
  entityTypes: string[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrevious: boolean;
  };
};

function formatAction(action: string): string {
  return action.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default async function AdminAuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/audit-logs");
  if (!me.data.permissions.includes("users:manage")) redirect("/admin");

  const params = await searchParams;
  const page = params.page ?? "1";
  const q = params.q ?? "";
  const entityType = params.entityType ?? "";

  const qs = new URLSearchParams({
    page,
    pageSize: "30",
    ...(q ? { q } : {}),
    ...(entityType ? { entityType } : {}),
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

  const pageLink = (p: number) => {
    const s = new URLSearchParams({
      page: String(p),
      ...(q ? { q } : {}),
      ...(entityType ? { entityType } : {}),
    });
    return `/admin/audit-logs?${s}`;
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Security &amp; Compliance</p>
        <h1 className="text-2xl font-bold text-slate-900">Audit Logs</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          {data.pagination.total} recorded event{data.pagination.total === 1 ? "" : "s"}.
        </p>
      </div>

      <form method="GET" action="/admin/audit-logs" className="card flex flex-wrap items-center gap-2 p-3">
        <input
          name="q"
          defaultValue={q}
          placeholder="Search action, entity, or admin name…"
          className="input max-w-xs"
        />
        <select name="entityType" defaultValue={entityType} className="input w-44">
          <option value="">All entity types</option>
          {data.entityTypes.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
        <button type="submit" className="btn-primary">Filter</button>
        <Link href="/admin/audit-logs" className="btn-secondary">Clear</Link>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-[780px] w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Details</th>
              <th className="px-4 py-3">When</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.logs.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                  No audit events match your filters.
                </td>
              </tr>
            )}
            {data.logs.map((log) => (
              <tr key={log.id} className="align-top transition hover:bg-slate-50/70">
                <td className="px-4 py-3 font-semibold text-slate-900">
                  {formatAction(log.action)}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <p className="font-medium text-slate-900">{log.actor?.fullName ?? "System"}</p>
                  {log.actor?.email && <p>{log.actor.email}</p>}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {log.entityType ? (
                    <>
                      <span className="badge bg-slate-100 text-slate-700">{log.entityType}</span>
                      {log.entityId && (
                        <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                          {log.entityId.slice(0, 14)}
                        </p>
                      )}
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                  {log.metadata ? JSON.stringify(log.metadata).slice(0, 90) : "—"}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">
                  {formatDate(log.occurredAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data.pagination.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-2">
          {data.pagination.hasPrevious && (
            <Link href={pageLink(data.pagination.page - 1)} className="btn-secondary px-3 py-1.5 text-sm">
              Previous
            </Link>
          )}
          <span className="text-sm text-slate-600">
            Page {data.pagination.page} of {data.pagination.totalPages}
          </span>
          {data.pagination.hasNext && (
            <Link href={pageLink(data.pagination.page + 1)} className="btn-secondary px-3 py-1.5 text-sm">
              Next
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
