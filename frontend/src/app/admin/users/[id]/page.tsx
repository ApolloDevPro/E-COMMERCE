import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { formatDate, formatMoney } from "@/lib/format";
import { statusBadgeClass, statusLabel } from "@/lib/commerce-types";
import { ServerApiError, serverApi, serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "User Details — Admin" };
export const dynamic = "force-dynamic";

type UserDetail = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  status: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  twoFactorEnabled: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  roles: string[];
  addresses: Array<{
    id: string;
    label: string | null;
    recipientName: string;
    phone: string;
    district: string;
    city: string;
    area: string;
    streetLine: string;
    isDefault: boolean;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    grandTotal: number;
    currency: string;
    placedAt: string;
  }>;
  loginHistory: Array<{
    id: string;
    method: string;
    success: boolean;
    flagged: boolean;
    reason: string | null;
    ipAddress: string | null;
    userAgent: string | null;
    occurredAt: string;
  }>;
  activeSessions: Array<{
    id: string;
    ipAddress: string | null;
    userAgent: string | null;
    createdAt: string;
    expiresAt: string;
  }>;
};

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/users");
  if (!me.data.permissions.includes("users:manage")) redirect("/admin?denied=users");

  const { id } = await params;
  let user: UserDetail;
  try {
    user = await serverApi<UserDetail>(`/api/admin/users/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ServerApiError && error.status === 404) notFound();
    if (error instanceof ServerApiError && (error.status === 401 || error.status === 403)) {
      redirect("/login?next=/admin/users");
    }
    throw error;
  }

  return (
    <div className="space-y-5">
      <div>
        <Link href="/admin/users" className="text-xs font-semibold text-orange-600 hover:text-orange-700">
          &larr; All users
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold text-slate-900">{user.fullName}</h1>
          <span className={`badge ${statusBadgeClass(user.status)}`}>
            {user.status.replaceAll("_", " ")}
          </span>
          {user.twoFactorEnabled && (
            <span className="badge bg-emerald-50 text-emerald-700">2FA Enabled</span>
          )}
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {user.email ?? "No email"} · {user.phone ?? "No phone"} · Joined {formatDate(user.createdAt)}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {user.roles.map((role) => (
            <span
              key={role}
              className={`badge text-[11px] ${
                role.includes("ADMIN") ? "bg-orange-100 text-orange-700" : "bg-slate-100 text-slate-700"
              }`}
            >
              {role.replaceAll("_", " ")}
            </span>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <section className="card overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-3">
              <h2 className="text-sm font-bold text-slate-900">Recent orders ({user.orders.length})</h2>
            </div>
            {user.orders.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">No orders placed yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Order</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Payment</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                      <th className="px-4 py-2.5">Placed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {user.orders.map((o) => (
                      <tr key={o.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5">
                          <Link
                            href={`/admin/orders/${o.id}`}
                            className="font-mono text-xs font-bold text-orange-600 hover:underline"
                          >
                            {o.orderNumber}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`badge ${statusBadgeClass(o.status)}`}>
                            {statusLabel(o.status)}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">{o.paymentStatus}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                          {formatMoney(o.grandTotal, o.currency)}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-500">{formatDate(o.placedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-3">
              <h2 className="text-sm font-bold text-slate-900">
                Login history ({user.loginHistory.length})
              </h2>
            </div>
            {user.loginHistory.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">No login events recorded.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-50 text-left uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Result</th>
                      <th className="px-4 py-2">Method</th>
                      <th className="px-4 py-2">IP</th>
                      <th className="px-4 py-2">When</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {user.loginHistory.map((h) => (
                      <tr key={h.id}>
                        <td className="px-4 py-2">
                          <span
                            className={`badge ${
                              h.success
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {h.success ? "Success" : h.reason ?? "Failed"}
                          </span>
                          {h.flagged && (
                            <span className="ml-1 badge bg-amber-50 text-amber-700">Flagged</span>
                          )}
                        </td>
                        <td className="px-4 py-2 font-mono text-slate-600">{h.method}</td>
                        <td className="px-4 py-2 font-mono text-slate-500">{h.ipAddress ?? "—"}</td>
                        <td className="px-4 py-2 text-slate-500">{formatDate(h.occurredAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="card p-5">
            <h2 className="text-sm font-bold text-slate-900">Account security</h2>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Email verified</dt>
                <dd className="font-semibold text-slate-800">{user.emailVerified ? "Yes" : "No"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Phone verified</dt>
                <dd className="font-semibold text-slate-800">{user.phoneVerified ? "Yes" : "No"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Active sessions</dt>
                <dd className="font-semibold text-slate-800">{user.activeSessions.length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Failed attempts</dt>
                <dd className="font-semibold text-slate-800">{user.failedLoginAttempts}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Last login</dt>
                <dd className="font-semibold text-slate-800">
                  {user.lastLoginAt ? formatDate(user.lastLoginAt) : "Never"}
                </dd>
              </div>
            </dl>
          </section>

          <section className="card p-5">
            <h2 className="text-sm font-bold text-slate-900">
              Saved addresses ({user.addresses.length})
            </h2>
            {user.addresses.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No saved addresses.</p>
            ) : (
              <ul className="mt-3 space-y-3 text-xs">
                {user.addresses.map((addr) => (
                  <li key={addr.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <p className="font-semibold text-slate-900">
                      {addr.label ? `${addr.label} · ` : ""}
                      {addr.recipientName}
                      {addr.isDefault && (
                        <span className="ml-1.5 text-[10px] font-bold text-orange-600">DEFAULT</span>
                      )}
                    </p>
                    <p className="mt-0.5 text-slate-600">{addr.streetLine}</p>
                    <p className="text-slate-500">
                      {addr.area}, {addr.city}, {addr.district}
                    </p>
                    <p className="text-slate-500">{addr.phone}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
