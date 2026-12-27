import Link from "next/link";
import { redirect } from "next/navigation";
import { formatDate, formatDay, formatMoney } from "@/lib/format";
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
  salesTrend?: Array<{
    date: string;
    label: string;
    orders: number;
    revenue: number;
  }>;
  recentOrders?: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    status: string;
    paymentStatus: string;
    grandTotal: number;
    currency: string;
    placedAt: string;
    itemCount: number;
  }>;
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
  ACTIVE: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  PENDING_VERIFICATION: "bg-amber-50 text-amber-700 ring-amber-600/20",
  SUSPENDED: "bg-red-50 text-red-700 ring-red-600/20",
  DELETED: "bg-slate-100 text-slate-600 ring-slate-500/20",
  DELETION_REQUESTED: "bg-rose-50 text-rose-700 ring-rose-600/20",
};

const ORDER_STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-slate-100 text-slate-700 ring-slate-500/20",
  AWAITING_PAYMENT: "bg-amber-50 text-amber-700 ring-amber-600/20",
  CONFIRMED: "bg-sky-50 text-sky-700 ring-sky-600/20",
  PROCESSING: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
  PACKED: "bg-violet-50 text-violet-700 ring-violet-600/20",
  DISPATCHED: "bg-blue-50 text-blue-700 ring-blue-600/20",
  OUT_FOR_DELIVERY: "bg-blue-50 text-blue-700 ring-blue-600/20",
  DELIVERED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  COMPLETED: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  DELIVERY_FAILED: "bg-red-50 text-red-700 ring-red-600/20",
  RETURN_REQUESTED: "bg-rose-50 text-rose-700 ring-rose-600/20",
  RETURNED: "bg-rose-50 text-rose-700 ring-rose-600/20",
  CANCELLED: "bg-red-50 text-red-700 ring-red-600/20",
  REFUNDED: "bg-rose-50 text-rose-700 ring-rose-600/20",
  PARTIALLY_REFUNDED: "bg-amber-50 text-amber-700 ring-amber-600/20",
};

const PAYMENT_STATUS_DOT: Record<string, string> = {
  SUCCESSFUL: "bg-emerald-500",
  PENDING: "bg-amber-400",
  PROCESSING: "bg-sky-500",
  FAILED: "bg-red-500",
  CANCELLED: "bg-slate-400",
  EXPIRED: "bg-slate-400",
  REFUNDED: "bg-rose-500",
};

function formatAction(action: string): string {
  return action
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function compactMoney(value: number, currency = "UGX"): string {
  if (value >= 1_000_000) return `${currency} ${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${currency} ${Math.round(value / 1_000)}K`;
  return `${currency} ${Math.round(value)}`;
}

function initialsOf(name: string): string {
  return (
    name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "U"
  );
}

type IconName =
  | "orders"
  | "revenue"
  | "chart"
  | "alert"
  | "box"
  | "users"
  | "megaphone"
  | "clock"
  | "card"
  | "return"
  | "refund"
  | "ticket"
  | "spark"
  | "tag";

function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    className,
    "aria-hidden": true,
  } as const;
  switch (name) {
    case "orders":
      return (
        <svg {...common}>
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 4V3h6v1M8.5 10h7M8.5 14h7M8.5 18h4" />
        </svg>
      );
    case "revenue":
      return (
        <svg {...common}>
          <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
          <circle cx="12" cy="12" r="2.5" />
          <path strokeLinecap="round" d="M6 9.5v5M18 9.5v5" />
        </svg>
      );
    case "chart":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 19V5M4 19h16M8 16v-5M12.5 16V8M17 16v-3" />
        </svg>
      );
    case "alert":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4 3 19h18L12 4Z" />
          <path strokeLinecap="round" d="M12 10v4M12 17h.01" />
        </svg>
      );
    case "box":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m21 8-9-5-9 5v8l9 5 9-5V8Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m3 8 9 5 9-5M12 13v8" />
        </svg>
      );
    case "users":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 20a6.5 6.5 0 0 1 13 0" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 11a3 3 0 1 0 0-6M21.5 20a5.5 5.5 0 0 0-4.5-5.4" />
        </svg>
      );
    case "megaphone":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 10v4l12 5V5L4 10Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 8.5a4 4 0 0 1 0 7M6 14.5V19a1 1 0 0 0 1 1h2l1-4.5" />
        </svg>
      );
    case "clock":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
        </svg>
      );
    case "card":
      return (
        <svg {...common}>
          <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
          <path strokeLinecap="round" d="M2.5 10h19M6.5 15h3" />
        </svg>
      );
    case "return":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 9h11a5 5 0 0 1 0 10h-5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m8 5-4 4 4 4" />
        </svg>
      );
    case "refund":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.5 9.5c-.5-.9-1.4-1.5-2.5-1.5-1.7 0-3 1.3-3 3s1.3 3 3 3c1.1 0 2-.6 2.5-1.5M12 6.5v11" />
        </svg>
      );
    case "ticket":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 5.5h16v11H9l-5 4v-15Z" />
          <path strokeLinecap="round" d="M8 9.5h8M8 13h5" />
        </svg>
      );
    case "spark":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" />
        </svg>
      );
    case "tag":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M20.59 13.41 11 3H4v7l9.59 9.59a2 2 0 0 0 2.82 0l4.18-4.18a2 2 0 0 0 0-2.82Z" />
          <circle cx="8" cy="8" r="1.2" fill="currentColor" />
        </svg>
      );
  }
}

function SectionHeading({
  title,
  subtitle,
  href,
  linkLabel,
}: {
  title: string;
  subtitle?: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 border-b border-slate-200/80 px-4 py-4 sm:px-5">
      <div className="min-w-0">
        <h2 className="text-sm font-bold tracking-tight text-slate-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {href && linkLabel && (
        <Link
          href={href}
          className="shrink-0 whitespace-nowrap text-xs font-semibold text-orange-600 transition hover:text-orange-700"
        >
          {linkLabel} &rarr;
        </Link>
      )}
    </div>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-10 text-center text-sm text-slate-500">{children}</p>;
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const me = await serverApiSafe<{ fullName: string; permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin");
  const params = await searchParams;
  const deniedSection = params.denied ? params.denied.replaceAll("-", " ") : null;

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
  const canOrders = has("orders:view", "orders:manage");
  const canReturns = has("orders:manage", "orders:view", "refunds:manage", "support:manage");
  const attentionTotal = commerce
    ? commerce.toProcessCount +
      commerce.pendingPaymentsCount +
      commerce.pendingReturnsCount +
      commerce.pendingRefundsCount +
      commerce.openTicketsCount
    : 0;

  const commerceCards = commerce
    ? [
        {
          label: "Orders today",
          value: String(commerce.ordersToday),
          hint: `${commerce.toProcessCount} awaiting fulfilment`,
          href: canOrders ? "/admin/orders" : null,
          icon: "orders" as IconName,
          tile: "bg-sky-50 text-sky-600",
        },
        {
          label: "Sales today",
          value: formatMoney(commerce.salesTodayValue),
          hint: `${commerce.salesTodayCount} paid orders`,
          href: has("reports:view") ? "/admin/reports" : null,
          icon: "revenue" as IconName,
          tile: "bg-emerald-50 text-emerald-600",
        },
        {
          label: "Sales this month",
          value: formatMoney(commerce.salesThisMonthValue),
          hint: `${commerce.salesThisMonthCount} paid orders`,
          href: has("reports:view") ? "/admin/reports" : null,
          icon: "chart" as IconName,
          tile: "bg-violet-50 text-violet-600",
        },
        {
          label: "Needs attention",
          value: String(attentionTotal),
          hint:
            attentionTotal > 0
              ? `${commerce.pendingReturnsCount} returns · ${commerce.openTicketsCount} tickets open`
              : "Inbox clear across teams",
          href: null,
          icon: "alert" as IconName,
          tile:
            attentionTotal > 0 ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600",
        },
      ]
    : [];

  const queueItems = commerce
    ? [
        {
          label: "To fulfil",
          hint: "Orders awaiting processing",
          count: commerce.toProcessCount,
          href: canOrders ? "/admin/orders" : null,
          icon: "orders" as IconName,
        },
        {
          label: "Pending payments",
          hint: "Awaiting confirmation",
          count: commerce.pendingPaymentsCount,
          href: perms.includes("payments:manage") ? "/admin/payments" : null,
          icon: "card" as IconName,
        },
        {
          label: "Pending returns",
          hint: "Return requests in progress",
          count: commerce.pendingReturnsCount,
          href: canReturns ? "/admin/returns" : null,
          icon: "return" as IconName,
        },
        {
          label: "Pending refunds",
          hint: "Refunds to process",
          count: commerce.pendingRefundsCount,
          href: perms.includes("refunds:manage") ? "/admin/refunds" : null,
          icon: "refund" as IconName,
        },
        {
          label: "Open tickets",
          hint: "Support conversations",
          count: commerce.openTicketsCount,
          href: perms.includes("support:manage") ? "/admin/support" : null,
          icon: "ticket" as IconName,
        },
      ]
    : [];

  const quickActions = [
    ...(canOrders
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

  const today = new Intl.DateTimeFormat("en-UG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const salesTrend = data?.salesTrend ?? [];
  const weekRevenue = salesTrend.reduce((sum, day) => sum + day.revenue, 0);
  const weekOrders = salesTrend.reduce((sum, day) => sum + day.orders, 0);
  const maxRevenue = salesTrend.reduce((max, day) => Math.max(max, day.revenue), 0);
  const recentOrders = data?.recentOrders ?? [];

  const secondaryCards = [
    {
      label: "Total products",
      value: counts ? String(counts.totalProducts) : "—",
      hint: `${counts?.activeProducts ?? 0} active · ${counts?.discountedProducts ?? 0} on deal`,
      badge: `${counts?.featuredProducts ?? 0} featured`,
      badgeClass: "bg-orange-50 text-orange-700 ring-orange-600/20",
      tile: "bg-orange-50 text-orange-600",
      icon: "box" as IconName,
      href: perms.includes("catalogue:manage") ? "/admin/products" : null,
    },
    {
      label: "Stock alerts",
      value: data ? String(data.inventory.lowStockCount + data.inventory.outOfStockCount) : "—",
      hint: `${data?.inventory.lowStockCount ?? 0} low stock (&le; 5 units)`,
      badge: `${data?.inventory.outOfStockCount ?? 0} out`,
      badgeClass:
        (data?.inventory.outOfStockCount ?? 0) > 0
          ? "bg-red-50 text-red-700 ring-red-600/20"
          : "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
      tile: "bg-red-50 text-red-600",
      icon: "alert" as IconName,
      href: perms.includes("inventory:manage") ? "/admin/inventory" : null,
    },
    {
      label: "Customers",
      value: counts ? String(counts.totalUsers) : "—",
      hint: `${counts?.activeUsers ?? 0} active accounts`,
      badge: `${counts?.pendingUsers ?? 0} pending`,
      badgeClass: "bg-sky-50 text-sky-700 ring-sky-600/20",
      tile: "bg-sky-50 text-sky-600",
      icon: "users" as IconName,
      href: perms.includes("users:manage") ? "/admin/users" : null,
    },
    {
      label: "Marketing reach",
      value: counts ? String(counts.activeBanners) : "—",
      hint: `${counts?.totalImpressions ?? 0} views · ${counts?.totalClicks ?? 0} clicks`,
      badge: `${ctr}% CTR`,
      badgeClass: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
      tile: "bg-emerald-50 text-emerald-600",
      icon: "megaphone" as IconName,
      href: perms.includes("content:manage") ? "/admin/banners" : null,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-4 sm:space-y-5">
      {/* Hero header */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#6d28d9] via-[#9333ea] to-[#c026d3] px-4 py-5 shadow-xl shadow-purple-900/25 sm:px-8 sm:py-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-orange-400/30 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-rose-300/25 blur-3xl"
        />
        <div className="relative flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-3xl">
              Welcome back, {me.data.fullName.split(" ")[0]}
            </h1>
            <p className="mt-1.5 max-w-xl text-sm text-purple-50/90">
              Live snapshot of orders, revenue, inventory health and customer activity across your
              store.
            </p>
            <p className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-purple-100/80">
              <Icon name="clock" className="h-3.5 w-3.5" />
              {today}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {quickActions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className={
                  action.primary
                    ? "inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-orange-950/30 transition hover:bg-orange-400 sm:text-sm"
                    : "inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/25 sm:text-sm"
                }
              >
                {action.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {deniedSection && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span className="mt-0.5 text-red-500">
            <Icon name="alert" className="h-4 w-4" />
          </span>
          <span>
            You do not have permission to access the <strong className="capitalize">{deniedSection}</strong> section. Contact a Super Administrator if you need access.
          </span>
        </div>
      )}

      {!overview.ok && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="mt-0.5 text-amber-500">
            <Icon name="alert" className="h-4 w-4" />
          </span>
          <span>
            Could not load live metrics ({overview.message}). Restart the backend server if you just
            updated it.
          </span>
        </div>
      )}

      {commerceCards.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {commerceCards.map((card) => {
            const body = (
              <>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    {card.label}
                  </p>
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.tile}`}>
                    <Icon name={card.icon} />
                  </span>
                </div>
                <p className="mt-3 break-words text-2xl font-black tracking-tight text-slate-900 sm:text-[26px]">
                  {card.value}
                </p>
                <p className="mt-1 text-xs text-slate-500">{card.hint}</p>
              </>
            );
            const className =
              "group card p-4 transition duration-200 hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-md sm:p-5";
            return card.href ? (
              <Link key={card.label} href={card.href} className={className}>
                {body}
              </Link>
            ) : (
              <div key={card.label} className={className}>
                {body}
              </div>
            );
          })}
        </div>
      )}

      {/* Sales trend + Action queue */}
      {commerce && (
        <div className="grid gap-4 xl:grid-cols-3">
          <div className="card overflow-hidden xl:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200/80 px-4 py-4 sm:gap-4 sm:px-5">
              <div>
                <h2 className="text-sm font-bold tracking-tight text-slate-900">Sales overview</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Paid orders and revenue over the last 7 days
                </p>
              </div>
              <div className="flex items-center gap-4 sm:gap-7">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    7-day revenue
                  </p>
                  <p className="mt-0.5 text-lg font-black tracking-tight text-slate-900 sm:text-xl">
                    {compactMoney(weekRevenue)}
                  </p>
                </div>
                <div className="h-9 w-px bg-slate-200" aria-hidden="true" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Orders
                  </p>
                  <p className="mt-0.5 text-lg font-black tracking-tight text-slate-900 sm:text-xl">
                    {weekOrders}
                  </p>
                </div>
              </div>
            </div>
            <div className="p-4 sm:p-5">
              {salesTrend.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  Sales trend will appear once live metrics load.
                </p>
              ) : (
                <div className="relative">
                  <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-slate-400">
                    <span>{maxRevenue > 0 ? compactMoney(maxRevenue) : "No sales yet"}</span>
                    <span>Revenue per day</span>
                  </div>
                  <div className="relative">
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 flex h-36 flex-col justify-between sm:h-44"
                    >
                      {[0, 1, 2, 3].map((line) => (
                        <span key={line} className="block border-t border-dashed border-slate-200/80" />
                      ))}
                    </div>
                    <div className="relative flex h-36 items-end gap-1 sm:h-44 sm:gap-4">
                      {salesTrend.map((day, index) => {
                        const pct = maxRevenue > 0 ? (day.revenue / maxRevenue) * 100 : 0;
                        const isToday = index === salesTrend.length - 1;
                        return (
                          <div
                            key={day.date}
                            className="group flex h-full flex-1 flex-col items-center justify-end gap-2"
                          >
                            <div className="relative flex w-full flex-1 items-end justify-center">
                              <div
                                title={`${day.label}: ${formatMoney(day.revenue)} · ${day.orders} orders`}
                                style={{
                                  height: `${day.revenue > 0 ? Math.max(pct, 4) : 0}%`,
                                }}
                                className={`w-full max-w-11 rounded-t-lg transition-all duration-300 ${
                                  isToday
                                    ? "bg-gradient-to-t from-orange-600 to-amber-400 shadow-md shadow-orange-500/20"
                                    : "bg-slate-200 group-hover:bg-slate-300"
                                }`}
                              />
                            </div>
                            <div className="text-center">
                              <span
                                className={`block text-[10px] font-semibold sm:text-[11px] ${
                                  isToday ? "text-orange-600" : "text-slate-500"
                                }`}
                              >
                                {day.label}
                              </span>
                              <span className="hidden text-[10px] text-slate-400 sm:block">
                                {day.orders} {day.orders === 1 ? "order" : "orders"}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="card flex flex-col overflow-hidden">
            <SectionHeading title="Action queue" subtitle="Work waiting on your team right now" />
            <div className="flex-1 divide-y divide-slate-100">
              {queueItems.map((item) => {
                const active = item.count > 0;
                const body = (
                  <>
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        active ? "bg-amber-50 text-amber-600" : "bg-slate-100 text-slate-400"
                      }`}
                    >
                      <Icon name={item.icon} className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">
                        {item.label}
                      </span>
                      <span className="block truncate text-xs text-slate-500">{item.hint}</span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${
                        active
                          ? "bg-amber-50 text-amber-700 ring-amber-600/20"
                          : "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                      }`}
                    >
                      {item.count}
                    </span>
                    {item.href && (
                      <span
                        aria-hidden="true"
                        className="shrink-0 text-slate-300 transition group-hover:text-orange-500"
                      >
                        &rsaquo;
                      </span>
                    )}
                  </>
                );
                const className =
                  "group flex items-center gap-3 px-4 py-3 transition sm:px-5 " +
                  (item.href ? "hover:bg-slate-50/80" : "");
                return item.href ? (
                  <Link key={item.label} href={item.href} className={className}>
                    {body}
                  </Link>
                ) : (
                  <div key={item.label} className={className}>
                    {body}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Secondary KPI row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {secondaryCards.map((card) => {
          const body = (
            <>
              <div className="flex items-start justify-between gap-3">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.tile}`}>
                  <Icon name={card.icon} />
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${card.badgeClass}`}
                >
                  {card.badge}
                </span>
              </div>
              <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">
                {card.label}
              </p>
              <p className="mt-1 text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
                {card.value}
              </p>
              <p className="mt-1 text-xs text-slate-500">{card.hint}</p>
            </>
          );
          const className =
            "card p-4 transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md sm:p-5";
          return card.href ? (
            <Link key={card.label} href={card.href} className={className}>
              {body}
            </Link>
          ) : (
            <div key={card.label} className={className}>
              {body}
            </div>
          );
        })}
      </div>

      {/* Recent orders + Inventory alerts */}
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="card overflow-hidden xl:col-span-2">
          <SectionHeading
            title="Recent orders"
            subtitle="Latest orders placed in your store"
            href={canOrders ? "/admin/orders" : undefined}
            linkLabel="All orders"
          />
          {recentOrders.length === 0 ? (
            <EmptyState>No orders yet.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-5 py-2.5">Order</th>
                    <th scope="col" className="px-3 py-2.5">Customer</th>
                    <th scope="col" className="px-3 py-2.5">Items</th>
                    <th scope="col" className="px-3 py-2.5">Status</th>
                    <th scope="col" className="px-3 py-2.5">Payment</th>
                    <th scope="col" className="px-5 py-2.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentOrders.map((order) => (
                    <tr key={order.id} className="transition hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <span className="block font-mono text-xs font-semibold text-slate-900">
                          {order.orderNumber}
                        </span>
                        <span className="block text-[11px] text-slate-400">
                          {formatDay(order.placedAt)}
                        </span>
                      </td>
                      <td className="max-w-[160px] truncate px-3 py-3 text-sm font-medium text-slate-700">
                        {order.customerName}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-500">
                        {order.itemCount} {order.itemCount === 1 ? "item" : "items"}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 ring-inset ${
                            ORDER_STATUS_STYLES[order.status] ?? "bg-slate-100 text-slate-700 ring-slate-500/20"
                          }`}
                        >
                          {order.status.replaceAll("_", " ")}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-slate-600">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              PAYMENT_STATUS_DOT[order.paymentStatus] ?? "bg-slate-400"
                            }`}
                          />
                          {order.paymentStatus.replaceAll("_", " ").toLowerCase()}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right text-sm font-bold text-slate-900">
                        {formatMoney(order.grandTotal, order.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card flex flex-col overflow-hidden">
          <SectionHeading
            title="Inventory alerts"
            subtitle="Active variants with 5 or fewer units left"
            href={perms.includes("inventory:manage") ? "/admin/inventory" : undefined}
            linkLabel="Restock"
          />
          <div className="flex-1 divide-y divide-slate-100">
            {(!data || data.inventory.alerts.length === 0) && (
              <p className="px-5 py-10 text-center text-sm font-medium text-emerald-700">
                All active variants are well stocked.
              </p>
            )}
            {data?.inventory.alerts.slice(0, 6).map((alert) => (
              <div
                key={alert.id}
                className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50/70 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      alert.stockQuantity <= 0
                        ? "bg-red-50 text-red-600"
                        : "bg-amber-50 text-amber-600"
                    }`}
                  >
                    <Icon name="box" className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="line-clamp-1 text-sm font-semibold text-slate-900">
                      {alert.product.name}
                    </p>
                    <p className="truncate font-mono text-[11px] text-slate-500">
                      {alert.sku} · {alert.title}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${
                    alert.stockQuantity <= 0
                      ? "bg-red-50 text-red-700 ring-red-600/20"
                      : "bg-amber-50 text-amber-800 ring-amber-600/20"
                  }`}
                >
                  {alert.stockQuantity <= 0 ? "Out of stock" : `${alert.stockQuantity} left`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Catalogue status + Taxonomy */}
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="card overflow-hidden xl:col-span-2">
          <SectionHeading
            title="Catalogue status"
            subtitle={`Distribution across all ${totalProducts} products`}
            href={perms.includes("catalogue:manage") ? "/admin/products" : undefined}
            linkLabel="Manage catalogue"
          />
          <div className="p-5">
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
              {statusBreakdown.map((seg) => {
                const pct = totalProducts > 0 ? (seg.count / totalProducts) * 100 : 0;
                if (pct === 0) return null;
                return (
                  <div
                    key={seg.label}
                    className={`${seg.color} transition-all`}
                    style={{ width: `${pct}%` }}
                    title={`${seg.label}: ${seg.count}`}
                  />
                );
              })}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {statusBreakdown.map((seg) => (
                <div key={seg.label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${seg.color}`} />
                    <span className="text-xs font-medium text-slate-600">{seg.label}</span>
                  </div>
                  <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">
                    {seg.count}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card flex flex-col overflow-hidden">
          <SectionHeading title="Store taxonomy" subtitle="Structure behind browse & filters" />
          <div className="flex flex-1 flex-col justify-between p-5">
            <div className="space-y-2.5">
              <Link
                href="/admin/categories"
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 transition hover:border-orange-200 hover:bg-orange-50/50"
              >
                <span className="flex items-center gap-2.5 text-sm text-slate-600">
                  <Icon name="tag" className="h-4 w-4 text-slate-400" />
                  Categories
                </span>
                <span className="text-lg font-bold text-slate-900">{counts?.totalCategories ?? "—"}</span>
              </Link>
              <Link
                href="/admin/brands"
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 transition hover:border-orange-200 hover:bg-orange-50/50"
              >
                <span className="flex items-center gap-2.5 text-sm text-slate-600">
                  <Icon name="spark" className="h-4 w-4 text-slate-400" />
                  Brands
                </span>
                <span className="text-lg font-bold text-slate-900">{counts?.totalBrands ?? "—"}</span>
              </Link>
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                <span className="flex items-center gap-2.5 text-sm text-slate-600">
                  <Icon name="megaphone" className="h-4 w-4 text-slate-400" />
                  Hero banners
                </span>
                <span className="text-lg font-bold text-slate-900">{counts?.totalBanners ?? "—"}</span>
              </div>
            </div>
            {perms.includes("catalogue:manage") && (
              <Link
                href="/admin/categories"
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-orange-600 transition hover:text-orange-700"
              >
                Organise catalogue &rarr;
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Top products + Recent users */}
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="card overflow-hidden xl:col-span-2">
          <SectionHeading
            title="Top products"
            subtitle="Ranked by sales and views"
            href={perms.includes("catalogue:manage") ? "/admin/products" : undefined}
            linkLabel="View all"
          />
          <div className="divide-y divide-slate-100">
            {(!data || data.topProducts.length === 0) && <EmptyState>No active products yet.</EmptyState>}
            {data?.topProducts.map((product, index) => (
              <div key={product.id} className="flex items-center gap-2.5 px-4 py-3 transition hover:bg-slate-50/70 sm:gap-3 sm:px-5">
                <span className="w-5 shrink-0 text-center text-xs font-bold text-slate-400">
                  {index + 1}
                </span>
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                  {product.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/products/${product.slug}`}
                    target="_blank"
                    className="line-clamp-1 text-sm font-semibold text-slate-900 transition hover:text-orange-600"
                  >
                    {product.name}
                  </Link>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {product.salesCount} sold <span className="text-slate-300">·</span>{" "}
                    {product.viewCount} views
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs font-bold text-slate-900 sm:text-sm">
                    {formatMoney(product.currentPrice, product.currency)}
                  </p>
                  {product.isFeatured && (
                    <span className="mt-0.5 inline-block rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-orange-700">
                      Featured
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card flex flex-col overflow-hidden">
          <SectionHeading
            title="Recent users"
            subtitle="Newest customer and staff accounts"
            href={perms.includes("users:manage") ? "/admin/users" : undefined}
            linkLabel="Manage users"
          />
          <div className="flex-1 divide-y divide-slate-100">
            {(!data || data.recentUsers.length === 0) && <EmptyState>No users yet.</EmptyState>}
            {data?.recentUsers.map((user) => (
              <div
                key={user.id}
                className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50/70 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                    {initialsOf(user.fullName)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{user.fullName}</p>
                    <p className="truncate text-xs text-slate-500">{user.email ?? user.phone ?? "—"}</p>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 ring-inset ${
                      USER_STATUS_STYLES[user.status] ?? "bg-slate-100 text-slate-600 ring-slate-500/20"
                    }`}
                  >
                    {user.status.replaceAll("_", " ")}
                  </span>
                  <span className="text-[11px] text-slate-400">{formatDay(user.createdAt)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent admin activity */}
      <div className="card overflow-hidden">
        <SectionHeading title="Recent admin activity" subtitle="Latest changes made by staff" />
        {(!data || data.recentActivity.length === 0) && <EmptyState>No activity recorded yet.</EmptyState>}
        {data && data.recentActivity.length > 0 && (
          <div className="grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0">
            {data.recentActivity.slice(0, 8).map((log, index) => (
              <div
                key={log.id}
                className={`flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50/70 sm:px-5 ${
                  index % 2 === 0 ? "sm:border-r sm:border-slate-100" : ""
                } ${index < 2 ? "" : "sm:border-t sm:border-slate-100"}`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <Icon name="clock" className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {formatAction(log.action)}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {log.actor}
                      {log.entityType ? ` · ${log.entityType}` : ""}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-[11px] text-slate-400">
                  {formatDate(log.occurredAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
