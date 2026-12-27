"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiJson } from "@/lib/api";
import { formatDate } from "@/lib/format";
import PasswordInput from "@/components/PasswordInput";
import {
  isValidEmail,
  normalizePhone,
  validatePasswordStrength,
} from "@/lib/auth-validation";

export type AdminUserRow = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  twoFactorEnabled?: boolean;
  failedLoginAttempts?: number;
  lockedUntil?: string | null;
  activeSessions?: number;
  lastLoginAt: string | null;
  createdAt: string;
  roles: string[];
};

export type RoleOption = {
  code: string;
  name: string;
  description: string | null;
};

export type UsersPagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
};

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-700",
  PENDING_VERIFICATION: "bg-amber-50 text-amber-700",
  SUSPENDED: "bg-red-50 text-red-700",
  DELETED: "bg-slate-200 text-slate-600",
  DELETION_REQUESTED: "bg-rose-100 text-rose-700",
};

type CreateForm = {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  roles: string[];
};

const EMPTY_CREATE: CreateForm = {
  fullName: "",
  email: "",
  phone: "",
  password: "",
  roles: ["CUSTOMER"],
};

export default function AdminUsersClient({
  initialUsers,
  initialPagination,
  availableRoles,
  canManageRoles,
  initialSearch = "",
  initialStatus = "",
  initialRole = "",
}: {
  initialUsers: AdminUserRow[];
  initialPagination: UsersPagination;
  availableRoles: RoleOption[];
  canManageRoles: boolean;
  initialSearch?: string;
  initialStatus?: string;
  initialRole?: string;
}) {
  const router = useRouter();
  const [now] = useState(() => Date.now());
  const [prevInitial, setPrevInitial] = useState(initialUsers);
  const [users, setUsers] = useState<AdminUserRow[]>(initialUsers);
  const [pagination, setPagination] = useState<UsersPagination>(initialPagination);
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [roleFilter, setRoleFilter] = useState(initialRole);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateForm>(EMPTY_CREATE);
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  if (prevInitial !== initialUsers) {
    setPrevInitial(initialUsers);
    setUsers(initialUsers);
    setPagination(initialPagination);
  }

  function applyFilters(next: { q?: string; status?: string; role?: string; page?: number }) {
    const q = (next.q ?? search).trim();
    const status = next.status ?? statusFilter;
    const role = next.role ?? roleFilter;
    const page = next.page ?? 1;
    const params = new URLSearchParams({
      ...(q ? { q } : {}),
      ...(status ? { status } : {}),
      ...(role ? { role } : {}),
      ...(page > 1 ? { page: String(page) } : {}),
    });
    const qs = params.toString();
    router.push(`/admin/users${qs ? `?${qs}` : ""}`);
  }

  function openRolesModal(user: AdminUserRow) {
    setEditingUser(user);
    setSelectedRoles([...user.roles]);
    setFormError(null);
  }

  function toggleRole(code: string) {
    setSelectedRoles((prev) =>
      prev.includes(code) ? prev.filter((r) => r !== code) : [...prev, code],
    );
  }

  function toggleCreateRole(code: string) {
    setCreateForm((prev) => ({
      ...prev,
      roles: prev.roles.includes(code)
        ? prev.roles.filter((r) => r !== code)
        : [...prev.roles, code],
    }));
  }

  async function saveRoles(e: FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    if (selectedRoles.length === 0) {
      setFormError("Assign at least one role.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await apiJson(`/api/admin/users/${editingUser.id}/roles`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roles: selectedRoles }),
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === editingUser.id ? { ...u, roles: [...selectedRoles] } : u,
        ),
      );
      setBanner({ kind: "ok", text: `Updated roles for ${editingUser.fullName}.` });
      setEditingUser(null);
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not update roles");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    const fullName = createForm.fullName.trim();
    const email = createForm.email.trim();
    const phone = createForm.phone.trim();

    if (fullName.length < 2) {
      setCreateError("Enter the user's full name (at least 2 characters).");
      return;
    }
    if (!email && !phone) {
      setCreateError("Provide an email address or phone number.");
      return;
    }
    if (email && !isValidEmail(email)) {
      setCreateError("Enter a valid email address.");
      return;
    }
    if (phone && (phone.length < 7 || !normalizePhone(phone))) {
      setCreateError("Enter a valid phone number (e.g. 07XXXXXXXX).");
      return;
    }
    const problems = validatePasswordStrength(createForm.password, {
      email: email || null,
      phone: phone || null,
      fullName,
    });
    if (problems.length > 0) {
      setCreateError(problems[0]);
      return;
    }
    if (createForm.roles.length === 0) {
      setCreateError("Select at least one role.");
      return;
    }

    setCreating(true);
    try {
      const created = await apiJson<AdminUserRow>("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email: email || undefined,
          phone: phone || undefined,
          password: createForm.password,
          roles: createForm.roles,
        }),
      });
      setUsers((prev) => [created, ...prev]);
      setPagination((prev) => ({ ...prev, total: prev.total + 1 }));
      setBanner({ kind: "ok", text: `Created account for ${created.fullName}.` });
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE);
      router.refresh();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Could not create user");
    } finally {
      setCreating(false);
    }
  }

  async function runUserAction(
    user: AdminUserRow,
    action: "SUSPEND" | "ACTIVATE" | "UNLOCK" | "REVOKE_SESSIONS",
    confirmText?: string,
  ) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusyId(user.id);
    setBanner(null);
    try {
      await apiJson(`/api/admin/users/${user.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      setUsers((prev) =>
        prev.map((u) => {
          if (u.id !== user.id) return u;
          if (action === "ACTIVATE") return { ...u, status: "ACTIVE", lockedUntil: null, failedLoginAttempts: 0 };
          if (action === "SUSPEND") return { ...u, status: "SUSPENDED", activeSessions: 0 };
          if (action === "UNLOCK") return { ...u, lockedUntil: null, failedLoginAttempts: 0 };
          return { ...u, activeSessions: 0 };
        }),
      );
      setBanner({ kind: "ok", text: `Updated account for ${user.fullName}.` });
      router.refresh();
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Action failed" });
    } finally {
      setBusyId(null);
    }
  }

  async function deleteUser(user: AdminUserRow) {
    if (
      !window.confirm(
        `Delete ${user.fullName}? Their personal details will be anonymised, sessions revoked and the account cannot be used again. Order records are retained.`,
      )
    ) {
      return;
    }
    setBusyId(user.id);
    setBanner(null);
    try {
      await apiJson(`/api/admin/users/${user.id}`, { method: "DELETE" });
      setUsers((prev) =>
        prev.map((u) =>
          u.id === user.id
            ? { ...u, fullName: "Deleted user", email: "", phone: null, status: "DELETED", activeSessions: 0 }
            : u,
        ),
      );
      setBanner({ kind: "ok", text: `Deleted and anonymised ${user.fullName}.` });
      router.refresh();
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Could not delete the user" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Access Control</p>
          <h1 className="text-2xl font-bold text-slate-900">Users &amp; Roles</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {pagination.total} registered account{pagination.total === 1 ? "" : "s"} · suspend/activate accounts, unlock logins, revoke sessions{canManageRoles ? ", create users, and assign roles" : ""}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCreateForm(EMPTY_CREATE);
            setCreateError(null);
            setCreateOpen(true);
          }}
          className="btn-primary text-sm"
        >
          + New user
        </button>
      </div>

      {banner && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            banner.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="ml-4 font-bold opacity-70 hover:opacity-100">
            &times;
          </button>
        </div>
      )}

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          applyFilters({ page: 1 });
        }}
        className="card flex flex-wrap items-center gap-2 p-3"
      >
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, email, or phone…"
          className="input max-w-xs"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            applyFilters({ status: e.target.value, page: 1 });
          }}
          className="input w-48"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PENDING_VERIFICATION">Pending verification</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="DELETION_REQUESTED">Deletion requested</option>
          <option value="DELETED">Deleted</option>
        </select>
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            applyFilters({ role: e.target.value, page: 1 });
          }}
          className="input w-48"
        >
          <option value="">All roles</option>
          {availableRoles.map((role) => (
            <option key={role.code} value={role.code}>
              {role.name}
            </option>
          ))}
        </select>
        <button type="submit" className="btn-primary text-sm">Filter</button>
        {(search || statusFilter || roleFilter) && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setStatusFilter("");
              setRoleFilter("");
              router.push("/admin/users");
            }}
            className="btn-secondary text-sm"
          >
            Clear
          </button>
        )}
      </form>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-[920px] w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Roles</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Last login</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                  No matching users found.
                </td>
              </tr>
            )}
            {users.map((user) => {
              const busy = busyId === user.id;
              const isLocked =
                Boolean(user.lockedUntil) && new Date(user.lockedUntil!).getTime() > now;
              return (
                <tr key={user.id} className="align-middle transition hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                        {user.fullName
                          .split(" ")
                          .slice(0, 2)
                          .map((p) => p[0])
                          .join("")
                          .toUpperCase()}
                      </span>
                      <div>
                        <Link
                          href={`/admin/users/${user.id}`}
                          className="font-semibold text-slate-900 hover:text-orange-600"
                        >
                          {user.fullName}
                        </Link>
                        <p className="text-[11px] text-slate-400">
                          Joined {formatDate(user.createdAt)}
                          {user.twoFactorEnabled ? " · 2FA" : ""}
                          {user.activeSessions ? ` · ${user.activeSessions} session${user.activeSessions === 1 ? "" : "s"}` : ""}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {user.email && (
                      <p>
                        {user.email}{" "}
                        {user.emailVerified && <span className="text-emerald-600" title="Verified">✓</span>}
                      </p>
                    )}
                    {user.phone && (
                      <p>
                        {user.phone}{" "}
                        {user.phoneVerified && <span className="text-emerald-600" title="Verified">✓</span>}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {user.roles.map((role) => (
                        <span
                          key={role}
                          className={`badge text-[10px] ${
                            role.includes("ADMIN")
                              ? "bg-orange-100 text-orange-700"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {role.replaceAll("_", " ")}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className={`badge ${STATUS_STYLES[user.status] ?? "bg-slate-100 text-slate-600"}`}>
                        {user.status.replaceAll("_", " ")}
                      </span>
                      {isLocked && (
                        <span className="badge bg-rose-100 text-rose-700">Locked</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {user.lastLoginAt ? formatDate(user.lastLoginAt) : "Never"}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-2 text-xs">
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="font-semibold text-slate-600 hover:text-slate-900"
                      >
                        View
                      </Link>
                      {canManageRoles && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openRolesModal(user)}
                          className="font-semibold text-orange-600 hover:text-orange-700"
                        >
                          Roles
                        </button>
                      )}
                      {isLocked && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => runUserAction(user, "UNLOCK")}
                          className="font-semibold text-sky-600 hover:text-sky-700"
                        >
                          Unlock
                        </button>
                      )}
                      {user.status !== "SUSPENDED" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runUserAction(
                              user,
                              "SUSPEND",
                              `Suspend ${user.fullName} and sign them out of all devices?`,
                            )
                          }
                          className="font-medium text-red-600 hover:text-red-700"
                        >
                          Suspend
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => runUserAction(user, "ACTIVATE")}
                          className="font-semibold text-emerald-600 hover:text-emerald-700"
                        >
                          Activate
                        </button>
                      )}
                      {(user.activeSessions ?? 0) > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runUserAction(
                              user,
                              "REVOKE_SESSIONS",
                              `Sign ${user.fullName} out of all active sessions?`,
                            )
                          }
                          className="font-medium text-slate-500 hover:text-slate-800"
                        >
                          Sign out
                        </button>
                      )}
                      {user.status !== "DELETED" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void deleteUser(user)}
                          className="font-medium text-red-600 hover:text-red-700"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <p className="text-slate-500">
            Page {pagination.page} of {pagination.totalPages} · {pagination.total} users
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={!pagination.hasPrevious}
              onClick={() => applyFilters({ page: pagination.page - 1 })}
              className="btn-secondary px-3 py-1.5 text-xs"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={!pagination.hasNext}
              onClick={() => applyFilters({ page: pagination.page + 1 })}
              className="btn-secondary px-3 py-1.5 text-xs"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Edit roles</h2>
                <p className="text-xs text-slate-500">{editingUser.fullName}</p>
              </div>
              <button type="button" onClick={() => setEditingUser(null)} className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100">
                &times;
              </button>
            </div>

            {formError && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={saveRoles} noValidate className="space-y-2.5">
              {availableRoles.map((role) => {
                const checked = selectedRoles.includes(role.code);
                return (
                  <label
                    key={role.code}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${
                      checked
                        ? "border-orange-300 bg-orange-50/70"
                        : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleRole(role.code)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-orange-600"
                    />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{role.name}</p>
                      {role.description && (
                        <p className="text-xs text-slate-500">{role.description}</p>
                      )}
                    </div>
                  </label>
                );
              })}

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setEditingUser(null)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Saving…" : "Save roles"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Create user</h2>
                <p className="text-xs text-slate-500">Account is created active and verified immediately.</p>
              </div>
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100">
                &times;
              </button>
            </div>

            {createError && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateUser} noValidate className="space-y-3">
              <div>
                <label htmlFor="nu-name" className="label">Full name</label>
                <input
                  id="nu-name"
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm((p) => ({ ...p, fullName: e.target.value }))}
                  className="input"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="nu-email" className="label">Email (optional)</label>
                  <input
                    id="nu-email"
                    type="email"
                    value={createForm.email}
                    onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))}
                    className="input"
                  />
                </div>
                <div>
                  <label htmlFor="nu-phone" className="label">Phone (optional)</label>
                  <input
                    id="nu-phone"
                    type="tel"
                    value={createForm.phone}
                    onChange={(e) => setCreateForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="07XXXXXXXX"
                    className="input"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="nu-pass" className="label">Temporary password</label>
                <PasswordInput
                  id="nu-pass"
                  autoComplete="new-password"
                  value={createForm.password}
                  onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))}
                  className="input"
                />
              </div>
              <div>
                <p className="label">Roles</p>
                <div className="space-y-1.5">
                  {availableRoles
                    .filter((role) => canManageRoles || role.code === "CUSTOMER")
                    .map((role) => (
                      <label key={role.code} className="flex items-center gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={createForm.roles.includes(role.code)}
                          onChange={() => toggleCreateRole(role.code)}
                          className="h-4 w-4 rounded border-slate-300 text-orange-600"
                        />
                        {role.name}
                      </label>
                    ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setCreateOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={creating} className="btn-primary">
                  {creating ? "Creating…" : "Create user"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
