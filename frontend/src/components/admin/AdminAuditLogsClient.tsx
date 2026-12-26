"use client";

import Link from "next/link";
import { useState } from "react";
import { API_URL } from "@/lib/api";
import { formatDate } from "@/lib/format";

export type AuditLogEntry = {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  occurredAt: string;
  actor: { id: string; fullName: string; email: string | null } | null;
};

export type AuditLogResponse = {
  logs: AuditLogEntry[];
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

export default function AdminAuditLogsClient({
  data,
  q,
  entityType,
  from,
  to,
}: {
  data: AuditLogResponse;
  q: string;
  entityType: string;
  from: string;
  to: string;
}) {
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);

  const pageLink = (p: number) => {
    const s = new URLSearchParams({
      page: String(p),
      ...(q ? { q } : {}),
      ...(entityType ? { entityType } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
    return `/admin/audit-logs?${s}`;
  };

  function exportCsv() {
    const s = new URLSearchParams({
      format: "csv",
      ...(q ? { q } : {}),
      ...(entityType ? { entityType } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
    window.open(`${API_URL}/api/admin/audit-logs?${s}`, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">
            Security &amp; Compliance
          </p>
          <h1 className="text-2xl font-bold text-slate-900">Audit Logs</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {data.pagination.total} recorded event{data.pagination.total === 1 ? "" : "s"}.
          </p>
        </div>
        <button type="button" onClick={exportCsv} className="btn-secondary text-sm">
          Export CSV
        </button>
      </div>

      <form
        method="GET"
        action="/admin/audit-logs"
        noValidate
        className="card flex flex-wrap items-end gap-2 p-3"
      >
        <div>
          <label htmlFor="audit-q" className="mb-1 block text-xs font-medium text-slate-500">
            Search
          </label>
          <input
            id="audit-q"
            name="q"
            defaultValue={q}
            placeholder="Action, entity, IP, or admin…"
            className="input w-56"
          />
        </div>
        <div>
          <label htmlFor="audit-entity" className="mb-1 block text-xs font-medium text-slate-500">
            Entity
          </label>
          <select id="audit-entity" name="entityType" defaultValue={entityType} className="input w-44">
            <option value="">All entity types</option>
            {data.entityTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="audit-from" className="mb-1 block text-xs font-medium text-slate-500">
            From
          </label>
          <input id="audit-from" name="from" type="date" defaultValue={from} className="input w-40" />
        </div>
        <div>
          <label htmlFor="audit-to" className="mb-1 block text-xs font-medium text-slate-500">
            To
          </label>
          <input id="audit-to" name="to" type="date" defaultValue={to} className="input w-40" />
        </div>
        <button type="submit" className="btn-primary">Filter</button>
        <Link href="/admin/audit-logs" className="btn-secondary">Clear</Link>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-[860px] w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">IP Address</th>
              <th className="px-4 py-3">Details</th>
              <th className="px-4 py-3">When</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.logs.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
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
                <td className="px-4 py-3 whitespace-nowrap font-mono text-xs text-slate-500">
                  {log.ipAddress || "—"}
                </td>
                <td className="px-4 py-3 text-xs">
                  {log.metadata ? (
                    <button
                      type="button"
                      onClick={() => setSelected(log)}
                      className="text-left font-mono text-[11px] text-orange-600 hover:underline"
                    >
                      {JSON.stringify(log.metadata).slice(0, 60)}
                      {JSON.stringify(log.metadata).length > 60 ? "…" : ""}
                    </button>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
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

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{formatAction(selected.action)}</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {selected.actor?.fullName ?? "System"} · {formatDate(selected.occurredAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="font-semibold text-slate-500">Entity</dt>
                <dd className="mt-0.5 font-mono text-slate-800">
                  {selected.entityType ?? "—"} {selected.entityId ?? ""}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-500">IP Address</dt>
                <dd className="mt-0.5 font-mono text-slate-800">{selected.ipAddress ?? "—"}</dd>
              </div>
            </dl>
            <div className="mt-4">
              <p className="mb-1 text-xs font-semibold text-slate-500">Metadata</p>
              <pre className="max-h-72 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
                {JSON.stringify(selected.metadata, null, 2)}
              </pre>
            </div>
            <div className="mt-5 flex justify-end">
              <button type="button" onClick={() => setSelected(null)} className="btn-secondary">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
