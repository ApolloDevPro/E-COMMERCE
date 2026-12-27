"use client";

import { useState } from "react";
import { ApiError, apiJson } from "@/lib/api";

type RoleRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  userCount: number;
  permissions: string[];
};

type PermissionDef = { code: string; description: string };

export default function AdminRolesClient({
  initialRoles,
  permissions,
}: {
  initialRoles: RoleRow[];
  permissions: PermissionDef[];
}) {
  const [roles, setRoles] = useState(initialRoles);
  const [drafts, setDrafts] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(initialRoles.map((role) => [role.code, role.permissions])),
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function toggle(roleCode: string, permission: string) {
    setDrafts((prev) => {
      const current = prev[roleCode] ?? [];
      return {
        ...prev,
        [roleCode]: current.includes(permission)
          ? current.filter((p) => p !== permission)
          : [...current, permission],
      };
    });
  }

  async function save(role: RoleRow) {
    setBusy(role.code);
    setError(null);
    setMessage(null);
    try {
      const result = await apiJson<{ permissions: string[] }>(
        `/api/admin/roles/${encodeURIComponent(role.code)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ permissions: drafts[role.code] ?? [] }),
        },
      );
      setRoles((prev) =>
        prev.map((r) => (r.code === role.code ? { ...r, permissions: result.permissions } : r)),
      );
      setMessage(`Permissions updated for ${role.name}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save permissions.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Roles &amp; permissions</h1>
        <p className="mt-1 text-sm text-slate-500">
          Control which actions each staff role can perform. The super administrator role always
          keeps every permission.
        </p>
      </div>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        {roles.map((role) => {
          const locked = role.code === "SUPER_ADMIN";
          const selected = drafts[role.code] ?? [];
          return (
            <section key={role.code} className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">{role.name}</h2>
                  <p className="text-xs text-slate-500">
                    {role.description} · {role.userCount} user{role.userCount === 1 ? "" : "s"}
                  </p>
                </div>
                <span className="badge bg-slate-100 font-mono text-slate-600">{role.code}</span>
              </div>
              <div className="mt-3 space-y-1.5">
                {permissions.map((permission) => (
                  <label
                    key={permission.code}
                    className="flex items-start gap-2 rounded-lg border border-slate-100 px-2 py-1.5 text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={selected.includes(permission.code)}
                      disabled={locked || busy === role.code}
                      onChange={() => toggle(role.code, permission.code)}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="font-mono font-semibold text-slate-700">{permission.code}</span>
                      <span className="block text-slate-500">{permission.description}</span>
                    </span>
                  </label>
                ))}
              </div>
              {!locked && (
                <button
                  type="button"
                  disabled={busy === role.code}
                  onClick={() => void save(role)}
                  className="btn-primary mt-3 px-4 py-2 text-sm"
                >
                  {busy === role.code ? "Saving..." : "Save permissions"}
                </button>
              )}
              {locked && (
                <p className="mt-3 text-xs text-slate-500">This role cannot be modified.</p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
