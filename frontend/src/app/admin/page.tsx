import Link from "next/link";
import { redirect } from "next/navigation";
import { formatDate, formatMoney } from "@/lib/format";
import { serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Admin Dashboard" };
export const dynamic = "force-dynamic";

type OverviewResponse = {
  counts: {
    totalProducts: number;
    activeProducts: number;
    draftProducts: number;
    inactiveProducts: number;
    archivedProducts: number;
    featuredProducts: number;
    discountedProducts: number;
    totalCategories: number;
    totalBrands: number;
    totalUsers: number;
    activeUsers: number;
    pendingUsers: number;
    activeBanners: number;
    totalBanners: number;
    totalImpressions: number;
    totalClicks: number;
  };
  commerce?: {
    ordersToday: number;
    salesTodayCount: number;
    salesTodayValue: number;
    salesThisMonthCount: number;
    salesThisMonthValue: number;
    toProcessCount: number;
    pendingPaymentsCount: number;
    pendingReturnsCount: number;
    pendingRefundsCount: number;
    openTicketsCount: number;
  };
  inventory: {
    outOfStockCount: number;
    lowStockCount: number;
    alerts: Array<{
      id: string;
      sku: string;
      title: string;
      stockQuantity: number;
      product: { id: string; name: string; slug: string; sku: string; status: string };
    }>;
  };
  topProducts: Array<{
    id: string;
    name: string;
    slug: string;
    sku: string;
    currentPrice: number;
    currency: string;
    salesCount: number;
    viewCount: number;
    isFeatured: boolean;
    imageUrl: string | null;
  }>;
  recentUsers: Array<{
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    status: string;
    createdAt: string;
    roles: string[];
  }>;
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string | null;
    entityId: string | null;
    actor: string;
    occurredAt: string;
  }>;
};

const USER_STATUS_STYLES: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-700",
  PENDING_VERIFICATION: "bg-amber-100 text-amber-700",
  SUSPENDED: "bg-red-100 text-red-700",
  DELETED: "bg-slate-200 text-slate-600",
  DELETION_REQUESTED: "bg-rose-100 text-rose-700",
};

function formatAction(action: string): string {
  return action
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export default async function AdminPage() {
  const me = await serverApiSafe<{ fullName: string; permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin");

  const overview = await serverApiSafe<OverviewResponse>("/api/admin/overview");
  const data = overview.ok ? overview.data : null;
  const counts = data?.counts;
  const totalProducts = counts?.totalProducts ?? 0;
  const ctr =
    counts && counts.totalImpressions > 0
      ? ((counts.totalClicks / counts.totalImpressions) * 100).toFixed(1)
      : "0.0";

  const statusBreakdown = [
    { label: "Active", count: counts?.activeProducts ?? 0, color: "bg-emerald-500" },
    { label: "Draft", count: counts?.draftProducts ?? 0, color: "bg-slate-400" },
    { label: "Inactive", count: counts?.inactiveProducts ?? 0, color: "bg-amber-400" },
    { label: "Archived", count: counts?.archivedProducts ?? 0, color: "bg-rose-500" },
  ];

  const perms = me.data.permissions;
  const has = (...needed: string[]) => needed.some((p) => perms.includes(p));
  const commerce = data?.commerce;
  const commerceCards = commerce
    ? [
        {
          label: "Orders today",
          value: String(commerce.ordersToday),
          hint: `${commerce.toProcessCount} awaiting fulfilment`,
          href: has("orders:view", "orders:manage") ? "/admin/orders" : null,
        },
        {
          label: "Sales today",
          value: formatMoney(commerce.salesTodayValue),
          hint: `${commerce.salesTodayCount} paid orders`,
          href: has("reports:view") ? "/admin/reports" : null,
        },
        {
          label: "Sales this month",
          value: formatMoney(commerce.salesThisMonthValue),
          hint: `${commerce.salesThisMonthCount} paid orders`,
          href: has("reports:view") ? "/admin/reports" : null,
        },
        {
          label: "Needs attention",
          value: String(
            commerce.toProcessCount +
              commerce.pendingPaymentsCount +
              commerce.pendingReturnsCount +
              commerce.pendingRefundsCount +
              commerce.openTicketsCount,
          ),
          hint: `${commerce.pendingPaymentsCount} payments · ${commerce.pendingReturnsCount} returns · ${commerce.pendingRefundsCount} refunds · ${commerce.openTicketsCount} tickets`,
          href: null,
        },
      ]
    : [];
  const quickActions = [
    ...(has("orders:view", "orders:manage")
      ? [{ label: "View orders", href: "/admin/orders", primary: !perms.includes("catalogue:manage") }]
      : []),
    ...(perms.includes("catalogue:manage")
      ? [
          { label: "Add product", href: "/admin/products?new=1", primary: true },
          { label: "Add category", href: "/admin/categories?new=1", primary: false },
          { label: "Add brand", href: "/admin/brands?new=1", primary: false },
        ]
      : []),
    ...(perms.includes("support:manage")
      ? [{ label: "Support inbox", href: "/admin/support", primary: false }]
      : []),
    ...(perms.includes("content:manage")
      ? [{ label: "Manage banners", href: "/admin/banners", primary: false }]
      : []),
    ...(perms.includes("users:manage")
      ? [{ label: "Manage users", href: "/admin/users", primary: false }]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">
            Dashboard Overview
          </p>
          <h1 className="mt-0.5 text-2xl font-bold text-slate-900 sm:text-3xl">
            Welcome back, {me.data.fullName.split(" ")[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live snapshot of your catalogue, inventory alerts, banners, and customers.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {quickActions.map((action) => (
            <Link
              key={action.href}
              href={action.href}
              className={action.primary ? "btn-primary px-3.5 py-2 text-xs sm:text-sm" : "btn-secondary px-3.5 py-2 text-xs sm:text-sm"}
            >
              {action.label}
            </Link>
          ))}
        </div>
      </div>

      {!overview.ok && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Could not load live metrics ({overview.message}). Restart the backend server if you just updated it.
        </div>
      )}

      {commerceCards.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {commerceCards.map((card) => {
            const body = (
              <>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {card.label}
                </p>
                <p className="mt-2 text-2xl font-black text-slate-900">{card.value}</p>
                <p className="mt-1 text-xs text-slate-500">{card.hint}</p>
              </>
            );
            return card.href ? (
              <Link
                key={card.label}
                href={card.href}
                className="card p-5 transition hover:border-orange-200 hover:shadow-sm"
              >
                {body}
              </Link>
            ) : (
              <div key={card.label} className="card p-5">
                {body}
              </div>
            );
          })}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <div className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Total products
            </p>
            <span className="rounded-lg bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700">
              {counts?.featuredProducts ?? 0} featured
            </span>
          </div>
          <p className="mt-2 text-3xl font-black text-slate-900">{counts?.totalProducts ?? "—"}</p>
          <p className="mt-1 text-xs text-slate-500">
            {counts?.activeProducts ?? 0} active · {counts?.discountedProducts ?? 0} on deal
          </p>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Stock alerts
            </p>
            <span
              className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                (data?.inventory.outOfStockCount ?? 0) > 0
                  ? "bg-red-50 text-red-700"
                  : "bg-emerald-50 text-emerald-700"
              }`}
            >
              {data?.inventory.outOfStockCount ?? 0} out
            </span>
          </div>
          <p className="mt-2 text-3xl font-black text-slate-900">
            {data ? data.inventory.lowStockCount + data.inventory.outOfStockCount : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data?.inventory.lowStockCount ?? 0} low stock (&le; 5 units)
          </p>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Users
            </p>
            <span className="rounded-lg bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-700">
              {counts?.pendingUsers ?? 0} pending
            </span>
          </div>
          <p className="mt-2 text-3xl font-black text-slate-900">{counts?.totalUsers ?? "—"}</p>
          <p className="mt-1 text-xs text-slate-500">
            {counts?.activeUsers ?? 0} active accounts
          </p>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Hero banners
            </p>
            <span className="rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
              {ctr}% CTR
            </span>
          </div>
          <p className="mt-2 text-3xl font-black text-slate-900">{counts?.activeBanners ?? "—"}</p>
          <p className="mt-1 text-xs text-slate-500">
            {counts?.totalImpressions ?? 0} views · {counts?.totalClicks ?? 0} clicks
          </p>
        </div>
      </div>

      {/* Product Status Bar + Catalogue Summary */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Catalogue status breakdown</h2>
              <p className="text-xs text-slate-500">Distribution of all {totalProducts} products</p>
            </div>
            <Link href="/admin/products" className="text-xs font-semibold text-orange-600 hover:text-orange-700">
              Manage &rarr;
            </Link>
          </div>

          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100">
            {statusBreakdown.map((seg) => {
              const pct = totalProducts > 0 ? (seg.count / totalProducts) * 100 : 0;
              if (pct === 0) return null;
              return (
                <div
                  key={seg.label}
                  className={seg.color}
                  style={{ width: `${pct}%` }}
                  title={`${seg.label}: ${seg.count}`}
                />
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {statusBreakdown.map((seg) => (
              <div key={seg.label} className="rounded-xl bg-slate-50 p-3">
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${seg.color}`} />
                  <span className="text-xs font-medium text-slate-600">{seg.label}</span>
                </div>
                <p className="mt-1 text-xl font-bold text-slate-900">{seg.count}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="card flex flex-col justify-between p-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Store taxonomy</h2>
            <p className="text-xs text-slate-500">Structure powering browse &amp; filters</p>
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
                <span className="text-sm text-slate-600">Categories</span>
                <span className="text-lg font-bold text-slate-900">{counts?.totalCategories ?? "—"}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
                <span className="text-sm text-slate-600">Brands</span>
                <span className="text-lg font-bold text-slate-900">{counts?.totalBrands ?? "—"}</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
                <span className="text-sm text-slate-600">Total banners</span>
                <span className="text-lg font-bold text-slate-900">{counts?.totalBanners ?? "—"}</span>
              </div>
            </div>
          </div>
          <Link href="/admin/categories" className="mt-4 text-xs font-semibold text-orange-600 hover:text-orange-700">
            Organise categories &rarr;
          </Link>
        </div>
      </div>

      {/* Top Products + Low Stock Alerts */}
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Top products</h2>
              <p className="text-xs text-slate-500">Ranked by sales and views</p>
            </div>
            <Link href="/admin/products" className="text-xs font-semibold text-orange-600 hover:text-orange-700">
              View all &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(!data || data.topProducts.length === 0) && (
              <p className="px-5 py-8 text-center text-sm text-slate-500">No active products yet.</p>
            )}
            {data?.topProducts.map((product) => (
              <div key={product.id} className="flex items-center gap-3 px-5 py-3">
                <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  {product.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <Link href={`/products/${product.slug}`} target="_blank" className="line-clamp-1 text-sm font-semibold text-slate-900 hover:text-orange-600">
                    {product.name}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {product.salesCount} sold · {product.viewCount} views
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold text-slate-900">
                    {formatMoney(product.currentPrice, product.currency)}
                  </p>
                  {product.isFeatured && (
                    <span className="text-[10px] font-bold uppercase text-orange-600">Featured</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Inventory alerts</h2>
              <p className="text-xs text-slate-500">Active variants with 5 or fewer units left</p>
            </div>
            <Link
              href={perms.includes("inventory:manage") ? "/admin/inventory" : "/admin/products"}
              className="text-xs font-semibold text-orange-600 hover:text-orange-700"
            >
              Restock &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(!data || data.inventory.alerts.length === 0) && (
              <p className="px-5 py-8 text-center text-sm text-emerald-700">
                All active variants are well stocked.
              </p>
            )}
            {data?.inventory.alerts.slice(0, 6).map((alert) => (
              <div key={alert.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="line-clamp-1 text-sm font-semibold text-slate-900">
                    {alert.product.name}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">
                    {alert.sku} · {alert.title}
                  </p>
                </div>
                <span
                  className={`badge shrink-0 ${
                    alert.stockQuantity <= 0
                      ? "bg-red-100 text-red-700"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {alert.stockQuantity <= 0 ? "Out of stock" : `${alert.stockQuantity} left`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Users + Recent Activity */}
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-bold text-slate-900">Recent users</h2>
            <Link href="/admin/users" className="text-xs font-semibold text-orange-600 hover:text-orange-700">
              Manage users &rarr;
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {(!data || data.recentUsers.length === 0) && (
              <p className="px-5 py-8 text-center text-sm text-slate-500">No users yet.</p>
            )}
            {data?.recentUsers.map((user) => (
              <div key={user.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">{user.fullName}</p>
                  <p className="truncate text-xs text-slate-500">{user.email ?? user.phone ?? "—"}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className={`badge ${USER_STATUS_STYLES[user.status] ?? "bg-slate-100 text-slate-600"}`}>
                    {user.status.replaceAll("_", " ")}
                  </span>
                  <span className="text-[11px] text-slate-400">{formatDate(user.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-bold text-slate-900">Recent admin activity</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {(!data || data.recentActivity.length === 0) && (
              <p className="px-5 py-8 text-center text-sm text-slate-500">No activity recorded yet.</p>
            )}
            {data?.recentActivity.slice(0, 6).map((log) => (
              <div key={log.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{formatAction(log.action)}</p>
                  <p className="text-xs text-slate-500">
                    {log.actor}
                    {log.entityType ? ` · ${log.entityType}` : ""}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-slate-400">
                  {formatDate(log.occurredAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
