"use client";

import { useState, type FormEvent } from "react";
import { API_URL, apiJson, ApiError } from "@/lib/api";
import { formatDay, formatMoney } from "@/lib/format";
import {
  statusBadgeClass,
  statusLabel,
  type ReportData,
} from "@/lib/commerce-types";

const heroGradient =
  "bg-gradient-to-br from-[#6d28d9] via-[#9333ea] to-[#c026d3]";

type IconName =
  | "revenue"
  | "orders"
  | "chart"
  | "profit"
  | "tag"
  | "tax"
  | "delivery"
  | "refund"
  | "cancel"
  | "return"
  | "truck"
  | "users"
  | "box"
  | "clock";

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
    case "revenue":
      return (
        <svg {...common}>
          <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
          <circle cx="12" cy="12" r="2.5" />
          <path strokeLinecap="round" d="M6 9.5v5M18 9.5v5" />
        </svg>
      );
    case "orders":
      return (
        <svg {...common}>
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 4V3h6v1M8.5 10h7M8.5 14h7M8.5 18h4" />
        </svg>
      );
    case "chart":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 19V5M4 19h16M8 16v-5M12.5 16V8M17 16v-3" />
        </svg>
      );
    case "profit":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m3 17 6-6 4 4 8-8M15 7h6v6" />
        </svg>
      );
    case "tag":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M20.59 13.41 11 3H4v7l9.59 9.59a2 2 0 0 0 2.82 0l4.18-4.18a2 2 0 0 0 0-2.82Z" />
          <circle cx="8" cy="8" r="1.2" fill="currentColor" />
        </svg>
      );
    case "tax":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 3h12v18l-3-2-3 2-3-2-3 2V3Z" />
          <path strokeLinecap="round" d="M9 8h6M9 12h6M9 16h3" />
        </svg>
      );
    case "delivery":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 6h11v10h-11zM13.5 9.5H18l3.5 3.5v3h-8" />
          <circle cx="6.5" cy="17.5" r="1.8" />
          <circle cx="17" cy="17.5" r="1.8" />
        </svg>
      );
    case "refund":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.5 9.5c-.5-.9-1.4-1.5-2.5-1.5-1.7 0-3 1.3-3 3s1.3 3 3 3c1.1 0 2-.6 2.5-1.5M12 6.5v11" />
        </svg>
      );
    case "cancel":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" d="m8.5 8.5 7 7M15.5 8.5l-7 7" />
        </svg>
      );
    case "return":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 9h11a5 5 0 0 1 0 10h-5" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m8 5-4 4 4 4" />
        </svg>
      );
    case "truck":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7h10v9H3zM13 10h4l3 3v3h-7" />
          <circle cx="7" cy="17.5" r="1.7" />
          <circle cx="16.5" cy="17.5" r="1.7" />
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
    case "box":
      return (
        <svg {...common}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m21 8-9-5-9 5v8l9 5 9-5V8Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m3 8 9 5 9-5M12 13v8" />
        </svg>
      );
    case "clock":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3 2" />
        </svg>
      );
  }
}

function SectionHeading({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200/80 px-5 py-4">
      <div className="min-w-0">
        <h2 className="text-sm font-bold tracking-tight text-slate-900">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-slate-500">{children}</p>;
}

function pad2(value: number) {
  return String(value).padStart(2, "0");
}

function localDate(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function shortDay(date: string) {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("en-UG", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(parsed);
}

function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

function DeltaBadge({
  current,
  previous,
  label,
  invert = false,
}: {
  current: number;
  previous: number;
  label: string;
  invert?: boolean;
}) {
  const change = percentChange(current, previous);
  let text: string;
  let tone: string;
  if (change === null) {
    text = "New";
    tone = "bg-purple-50 text-purple-700 ring-purple-600/20";
  } else {
    const up = change > 0;
    const flat = Math.abs(change) < 0.05;
    tone = flat
      ? "bg-slate-100 text-slate-600 ring-slate-500/20"
      : (invert ? !up : up)
        ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
        : "bg-red-50 text-red-700 ring-red-600/20";
    text = flat ? "0%" : `${up ? "↑" : "↓"} ${Math.abs(change).toFixed(1)}%`;
  }
  return (
    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
      <span className={`rounded-full px-1.5 py-0.5 font-bold ring-1 ring-inset ${tone}`}>{text}</span>
      {label}
    </p>
  );
}

function buildPresets() {
  const now = new Date();
  const today = localDate(now);
  const startOf = (daysAgo: number) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
    return localDate(d);
  };
  const monthStart = localDate(new Date(now.getFullYear(), now.getMonth(), 1));
  const lastMonthEnd = localDate(new Date(now.getFullYear(), now.getMonth(), 0));
  const lastMonthStart = localDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const yearStart = localDate(new Date(now.getFullYear(), 0, 1));
  return [
    { label: "Today", from: today, to: today },
    { label: "7 days", from: startOf(6), to: today },
    { label: "30 days", from: startOf(29), to: today },
    { label: "90 days", from: startOf(89), to: today },
    { label: "This month", from: monthStart, to: today },
    { label: "Last month", from: lastMonthStart, to: lastMonthEnd },
    { label: "This year", from: yearStart, to: today },
  ];
}

export default function AdminReportsClient({
  initial,
  initialFrom,
  initialTo,
}: {
  initial: ReportData;
  initialFrom: string;
  initialTo: string;
}) {
  const [data, setData] = useState(initial);
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "annual">("daily");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(
    nextFrom: string,
    nextTo: string,
    nextPeriod: "daily" | "weekly" | "monthly" | "annual" = period,
  ) {
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (nextFrom) params.set("from", nextFrom);
      if (nextTo) params.set("to", nextTo);
      params.set("period", nextPeriod);
      const qs = params.toString();
      setData(await apiJson<ReportData>(`/api/admin/reports${qs ? `?${qs}` : ""}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the report.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void load(from, to);
  }

  function applyPreset(nextFrom: string, nextTo: string) {
    setFrom(nextFrom);
    setTo(nextTo);
    void load(nextFrom, nextTo);
  }

  const presets = buildPresets();
  const csvHref = `${API_URL}/api/admin/reports?format=csv&period=${period}&from=${data.range.fromDate}&to=${data.range.toDate}`;
  const xlsHref = `${API_URL}/api/admin/reports?format=xls&period=${period}&from=${data.range.fromDate}&to=${data.range.toDate}`;
  const { summary, comparison, delivery, inventory } = data;

  const dailyMax = data.daily.reduce((max, d) => Math.max(max, d.netRevenue), 0);
  const categoryMax = data.categorySales.reduce((max, c) => Math.max(max, c.revenue), 0);
  const brandMax = data.brandSales.reduce((max, b) => Math.max(max, b.revenue), 0);
  const paymentTotal = data.paymentSummary.reduce((sum, p) => sum + p.revenue, 0);
  const statusMax = data.ordersByStatus.reduce((max, s) => Math.max(max, s.count), 0);
  const weekdayMax = data.weekdaySales.reduce((max, d) => Math.max(max, d.orders), 0);
  const peakHour = data.hourlySales.reduce(
    (best, bucket) => (bucket.orders > best.orders ? bucket : best),
    { hour: 0, orders: 0, revenue: 0 },
  );
  const hourlyMax = data.hourlySales.reduce((max, h) => Math.max(max, h.orders), 0);
  const dailyStep = Math.max(1, Math.ceil(data.daily.length / 8));

  const primaryCards = [
    {
      label: "Net revenue",
      value: formatMoney(summary.netRevenue),
      icon: "revenue" as IconName,
      tile: "bg-emerald-50 text-emerald-600",
      delta: { current: summary.netRevenue, previous: comparison.netRevenue },
    },
    {
      label: "Gross sales",
      value: formatMoney(summary.grossSales),
      icon: "chart" as IconName,
      tile: "bg-purple-50 text-purple-600",
      delta: { current: summary.grossSales, previous: comparison.grossSales },
    },
    {
      label: "Sales orders",
      value: String(summary.salesOrders),
      icon: "orders" as IconName,
      tile: "bg-sky-50 text-sky-600",
      delta: { current: summary.salesOrders, previous: comparison.salesOrders },
      note: `${summary.totalOrders} total placed`,
    },
    {
      label: "Average order value",
      value: formatMoney(summary.averageOrderValue),
      icon: "profit" as IconName,
      tile: "bg-orange-50 text-orange-600",
      delta: { current: summary.averageOrderValue, previous: comparison.averageOrderValue },
    },
  ];

  const secondaryCards = [
    {
      label: "Gross profit",
      value: formatMoney(summary.grossProfit),
      hint: `${summary.marginPercent}% margin · COGS ${formatMoney(summary.cogs)}`,
      icon: "profit" as IconName,
      tile: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Discounts",
      value: formatMoney(summary.discounts),
      hint: `${data.couponUsage.length} coupon codes used`,
      icon: "tag" as IconName,
      tile: "bg-amber-50 text-amber-600",
    },
    {
      label: "Tax collected",
      value: formatMoney(summary.tax),
      hint: `Delivery fees ${formatMoney(summary.deliveryFees)}`,
      icon: "tax" as IconName,
      tile: "bg-sky-50 text-sky-600",
    },
    {
      label: "Refunds",
      value: formatMoney(summary.refunds),
      hint: `${summary.refundCount} refunds · ${summary.refundRate}% of orders`,
      icon: "refund" as IconName,
      tile: "bg-rose-50 text-rose-600",
    },
  ];

  const healthStats = [
    {
      label: "Cancelled orders",
      value: `${summary.cancelledOrders}`,
      hint: `${summary.cancellationRate}% rate · ${formatMoney(summary.cancelledValue)}`,
      icon: "cancel" as IconName,
      tone: "bg-rose-50 text-rose-600",
    },
    {
      label: "Return requests",
      value: `${summary.returnsCount}`,
      hint: `${summary.returnRate}% of sales orders`,
      icon: "return" as IconName,
      tone: "bg-amber-50 text-amber-600",
    },
    {
      label: "Cost of goods",
      value: formatMoney(summary.cogs),
      hint: "Estimated from variant cost prices",
      icon: "box" as IconName,
      tone: "bg-slate-100 text-slate-600",
    },
    {
      label: "Avg delivery time",
      value: delivery.averageDeliveryHours !== null ? `${delivery.averageDeliveryHours} h` : "—",
      hint: `${delivery.deliveredShipments} delivered timed · ${delivery.failedDeliveries} failed`,
      icon: "truck" as IconName,
      tone: "bg-teal-50 text-teal-600",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-5">
      <section
        className={`relative overflow-hidden rounded-2xl ${heroGradient} px-5 py-6 text-white shadow-xl shadow-purple-900/25 print:hidden sm:px-8`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-28 h-64 w-64 rounded-full bg-orange-400/30 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-rose-300/25 blur-3xl"
        />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Reports</h1>
            <p className="mt-1.5 text-sm text-purple-50/90">
              Sales, profit, payments, delivery and inventory performance for{" "}
              {formatDay(data.range.from)} – {formatDay(data.range.to)}
            </p>
            <p className="mt-2 text-xs text-purple-100/80">
              Compared with {formatDay(comparison.fromDate)} – {formatDay(comparison.toDate)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/25 sm:text-sm"
            >
              Print / PDF
            </button>
            <a
              href={csvHref}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/30 bg-white/15 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/25 sm:text-sm"
            >
              CSV
            </a>
            <a
              href={xlsHref}
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-purple-950/30 transition hover:bg-orange-400 sm:text-sm"
            >
              Excel
            </a>
          </div>
        </div>
      </section>

      <form
        onSubmit={submit}
        className="card flex flex-wrap items-end gap-3 p-4 print:hidden"
      >
        <div>
          <label htmlFor="rep-from" className="mb-1 block text-xs font-semibold text-slate-600">
            From
          </label>
          <input
            id="rep-from"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="input"
          />
        </div>
        <div>
          <label htmlFor="rep-to" className="mb-1 block text-xs font-semibold text-slate-600">
            To
          </label>
          <input
            id="rep-to"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="input"
          />
        </div>
        <div>
          <label htmlFor="rep-period" className="mb-1 block text-xs font-semibold text-slate-600">
            Group by
          </label>
          <select
            id="rep-period"
            value={period}
            onChange={(e) => {
              const next = e.target.value as "daily" | "weekly" | "monthly" | "annual";
              setPeriod(next);
              void load(from, to, next);
            }}
            className="input"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="annual">Annual</option>
          </select>
        </div>
        <button type="submit" disabled={busy} className="btn-primary text-sm">
          {busy ? "Loading..." : "Apply range"}
        </button>
        <div className="flex flex-wrap gap-1.5 xl:ml-auto">
          {presets.map((preset) => {
            const active =
              !busy &&
              data.range.fromDate === preset.from &&
              data.range.toDate === preset.to;
            return (
              <button
                key={preset.label}
                type="button"
                disabled={busy}
                onClick={() => applyPreset(preset.from, preset.to)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-purple-600 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </form>

      {busy && (
        <div className="h-1 w-full overflow-hidden rounded-full bg-purple-100">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-purple-600" />
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {/* Primary KPIs with period comparison */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {primaryCards.map((card) => (
          <div key={card.label} className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {card.label}
              </p>
              <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.tile}`}>
                <Icon name={card.icon} />
              </span>
            </div>
            <p className="mt-3 truncate text-2xl font-black tracking-tight text-slate-900">
              {card.value}
            </p>
            <DeltaBadge
              current={card.delta.current}
              previous={card.delta.previous}
              label="vs previous period"
            />
            {"note" in card && card.note && (
              <p className="mt-1 text-[11px] text-slate-400">{card.note}</p>
            )}
          </div>
        ))}
      </div>

      {/* Secondary metrics */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {secondaryCards.map((card) => (
          <div key={card.label} className="card flex items-start gap-3.5 p-4">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.tile}`}>
              <Icon name={card.icon} />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {card.label}
              </p>
              <p className="mt-0.5 truncate text-lg font-bold tracking-tight text-slate-900">
                {card.value}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">{card.hint}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Order health strip */}
      <div className="card grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-4">
        {healthStats.map((stat) => (
          <div key={stat.label} className="flex items-center gap-3">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${stat.tone}`}>
              <Icon name={stat.icon} className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {stat.label}
              </p>
              <p className="text-lg font-bold leading-tight text-slate-900">{stat.value}</p>
              <p className="truncate text-[11px] text-slate-500">{stat.hint}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Sales trend */}
      <section className="card overflow-hidden">
        <SectionHeading
          title="Sales trend"
          subtitle={`Net revenue per day · ${data.daily.length} day${data.daily.length === 1 ? "" : "s"} in range`}
          right={
            <div className="text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Net revenue
              </p>
              <p className="text-lg font-black tracking-tight text-slate-900">
                {formatMoney(summary.netRevenue)}
              </p>
            </div>
          }
        />
        <div className="p-5">
          {dailyMax <= 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              No sales recorded in this range.
            </p>
          ) : (
            <>
              <div className="mb-2 flex items-center justify-between text-[11px] font-medium text-slate-400">
                <span>{formatMoney(dailyMax)}</span>
                <span>Net revenue per day</span>
              </div>
              <div className="overflow-x-auto">
                <div className="relative min-w-[560px]">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 flex h-52 flex-col justify-between"
                  >
                    {[0, 1, 2, 3].map((line) => (
                      <span key={line} className="block border-t border-dashed border-slate-200/80" />
                    ))}
                  </div>
                  <div className="relative flex h-52 items-end gap-1.5 sm:gap-2">
                    {data.daily.map((d, index) => {
                      const pct = dailyMax > 0 ? (d.netRevenue / dailyMax) * 100 : 0;
                      const showLabel =
                        index === 0 ||
                        index === data.daily.length - 1 ||
                        index % dailyStep === 0;
                      return (
                        <div
                          key={d.date}
                          className="group flex h-full min-w-[10px] flex-1 flex-col items-center justify-end gap-1.5"
                        >
                          <div className="relative flex w-full flex-1 items-end justify-center">
                            <div
                              title={`${shortDay(d.date)} · Net ${formatMoney(d.netRevenue)} · Gross ${formatMoney(d.grossSales)} · ${d.orders} orders`}
                              style={{
                                height: `${d.netRevenue > 0 ? Math.max(pct, 3) : 0}%`,
                              }}
                              className="w-full max-w-8 rounded-t bg-gradient-to-t from-purple-600 to-fuchsia-400 transition group-hover:from-purple-700 group-hover:to-fuchsia-500"
                            />
                          </div>
                          <span
                            className={`h-3 whitespace-nowrap text-[10px] font-medium text-slate-400 ${
                              showLabel ? "" : "invisible"
                            }`}
                          >
                            {shortDay(d.date)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Category, Brand, Payment mix */}
      <div className="grid gap-4 xl:grid-cols-3">
        <section className="card overflow-hidden">
          <SectionHeading title="Sales by category" subtitle="Revenue share by product category" />
          <div className="space-y-3 p-5">
            {data.categorySales.length === 0 && <EmptyState>No category sales in this range.</EmptyState>}
            {data.categorySales.slice(0, 8).map((c) => {
              const pct = categoryMax > 0 ? (c.revenue / categoryMax) * 100 : 0;
              const share = summary.netRevenue > 0 ? (c.revenue / summary.grossSales) * 100 : 0;
              return (
                <div key={c.categoryName}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-slate-800">{c.categoryName}</span>
                    <span className="shrink-0 text-xs font-semibold text-slate-900">
                      {formatMoney(c.revenue)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-purple-600 to-fuchsia-500"
                      style={{ width: `${Math.max(pct, 2)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {c.quantity} sold
                    {Number.isFinite(share) && summary.grossSales > 0
                      ? ` · ${share.toFixed(1)}% of gross sales`
                      : ""}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card overflow-hidden">
          <SectionHeading title="Sales by brand" subtitle="Top performing brands" />
          <div className="space-y-3 p-5">
            {data.brandSales.length === 0 && <EmptyState>No brand sales in this range.</EmptyState>}
            {data.brandSales.slice(0, 8).map((b) => {
              const pct = brandMax > 0 ? (b.revenue / brandMax) * 100 : 0;
              return (
                <div key={b.brandName}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="truncate font-medium text-slate-800">{b.brandName}</span>
                    <span className="shrink-0 text-xs font-semibold text-slate-900">
                      {formatMoney(b.revenue)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-teal-500 to-cyan-500"
                      style={{ width: `${Math.max(pct, 2)}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{b.quantity} units sold</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card overflow-hidden">
          <SectionHeading title="Payment mix" subtitle="Revenue and outstanding by method" />
          <div className="space-y-4 p-5">
            {data.paymentSummary.length === 0 && <EmptyState>No payment activity.</EmptyState>}
            {data.paymentSummary.map((p) => {
              const share = paymentTotal > 0 ? (p.revenue / paymentTotal) * 100 : 0;
              return (
                <div key={p.method}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium text-slate-800">{p.label}</span>
                    <span className="text-xs font-semibold text-slate-900">
                      {formatMoney(p.revenue)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-l-full bg-emerald-500"
                      style={{ width: `${p.revenue > 0 ? (p.paid / p.revenue) * share : 0}%` }}
                    />
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${p.revenue > 0 ? (p.outstanding / p.revenue) * share : 0}%` }}
                    />
                  </div>
                  <p className="mt-1 flex flex-wrap justify-between gap-2 text-[11px] text-slate-500">
                    <span>
                      {p.orders} orders · {share.toFixed(1)}% of revenue
                    </span>
                    <span>
                      Paid {formatMoney(p.paid)} · Outstanding {formatMoney(p.outstanding)}
                    </span>
                  </p>
                </div>
              );
            })}
            {data.paymentTransactions.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Transactions
                </p>
                <ul className="mt-2 space-y-1 text-xs">
                  {data.paymentTransactions.map((t) => (
                    <li key={`${t.method}-${t.status}`} className="flex justify-between gap-2">
                      <span className="text-slate-600">
                        {t.label} · {statusLabel(t.status)}
                      </span>
                      <span className="font-medium text-slate-900">
                        {t.count} · {formatMoney(t.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Orders by status + Weekday + Peak hours */}
      <div className="grid gap-4 xl:grid-cols-3">
        <section className="card overflow-hidden">
          <SectionHeading title="Orders by status" subtitle="Order pipeline for this range" />
          <div className="space-y-3 p-5">
            {data.ordersByStatus.length === 0 && <EmptyState>No orders in this range.</EmptyState>}
            {data.ordersByStatus.map((s) => (
              <div key={s.status}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className={`badge ${statusBadgeClass(s.status)}`}>{s.label}</span>
                  <span className="text-xs text-slate-600">
                    <span className="font-bold text-slate-900">{s.count}</span> orders ·{" "}
                    {formatMoney(s.value)}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-500 to-fuchsia-400"
                    style={{ width: `${statusMax > 0 ? Math.max((s.count / statusMax) * 100, 2) : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card overflow-hidden">
          <SectionHeading title="Busiest days" subtitle="Orders by day of week" />
          <div className="p-5">
            <div className="flex h-40 items-end gap-2">
              {data.weekdaySales.map((d) => {
                const pct = weekdayMax > 0 ? (d.orders / weekdayMax) * 100 : 0;
                return (
                  <div key={d.day} className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                    <div className="relative flex w-full flex-1 items-end justify-center">
                      <div
                        title={`${d.day}: ${d.orders} orders · ${formatMoney(d.revenue)}`}
                        style={{ height: `${d.orders > 0 ? Math.max(pct, 4) : 0}%` }}
                        className="w-full max-w-9 rounded-t-lg bg-gradient-to-t from-purple-600 to-fuchsia-400 transition group-hover:from-purple-700"
                      />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500">{d.day}</span>
                    <span className="text-[10px] text-slate-400">{d.orders}</span>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 text-[11px] text-slate-500">
              Highest:{" "}
              <span className="font-semibold text-slate-700">
                {[...data.weekdaySales].sort((a, b) => b.orders - a.orders)[0]?.day ?? "—"}
              </span>{" "}
              · Values on hover show revenue
            </p>
          </div>
        </section>

        <section className="card overflow-hidden">
          <SectionHeading title="Peak hours" subtitle="Orders by hour of day (UTC)" />
          <div className="p-5">
            {hourlyMax > 0 ? (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Peak hour
                    </p>
                    <p className="text-lg font-black text-slate-900">
                      {pad2(peakHour.hour)}:00 – {pad2((peakHour.hour + 1) % 24)}:00
                    </p>
                  </div>
                  <div className="h-8 w-px bg-slate-200" aria-hidden="true" />
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Orders / revenue
                    </p>
                    <p className="text-sm font-bold text-slate-900">
                      {peakHour.orders} · {formatMoney(peakHour.revenue)}
                    </p>
                  </div>
                </div>
                <div className="flex h-28 items-end gap-0.5">
                  {data.hourlySales.map((bucket) => {
                    const pct = hourlyMax > 0 ? (bucket.orders / hourlyMax) * 100 : 0;
                    return (
                      <div
                        key={bucket.hour}
                        title={`${pad2(bucket.hour)}:00 · ${bucket.orders} orders · ${formatMoney(bucket.revenue)}`}
                        style={{ height: `${bucket.orders > 0 ? Math.max(pct, 6) : 0}%` }}
                        className={`flex-1 rounded-t ${
                          bucket.hour === peakHour.hour
                            ? "bg-purple-600"
                            : "bg-slate-200 hover:bg-purple-300"
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="mt-1.5 flex justify-between text-[10px] text-slate-400">
                  <span>00</span>
                  <span>06</span>
                  <span>12</span>
                  <span>18</span>
                  <span>23</span>
                </div>
              </>
            ) : (
              <EmptyState>No orders to analyse yet.</EmptyState>
            )}
          </div>
        </section>
      </div>

      {/* Top products + Top customers */}
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="card overflow-hidden">
          <SectionHeading
            title="Top products"
            subtitle="Best sellers with estimated gross profit"
          />
          {data.topProducts.length === 0 ? (
            <EmptyState>No product sales in this range.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-5 py-2.5">Product</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Qty</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Revenue</th>
                    <th scope="col" className="px-3 py-2.5 text-right">Profit</th>
                    <th scope="col" className="px-5 py-2.5 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.topProducts.map((p, index) => {
                    const margin = p.revenue > 0 ? (p.profit / p.revenue) * 100 : 0;
                    return (
                      <tr key={p.sku} className="transition hover:bg-slate-50/70">
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-3">
                            <span className="w-4 shrink-0 text-xs font-bold text-slate-400">
                              {index + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="line-clamp-1 font-semibold text-slate-900">{p.productName}</p>
                              <p className="font-mono text-[11px] text-slate-500">{p.sku}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right text-slate-600">{p.quantity}</td>
                        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-slate-900">
                          {formatMoney(p.revenue)}
                        </td>
                        <td
                          className={`whitespace-nowrap px-3 py-3 text-right font-semibold ${
                            p.profit >= 0 ? "text-emerald-700" : "text-red-700"
                          }`}
                        >
                          {formatMoney(p.profit)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3 text-right text-xs font-semibold text-slate-600">
                          {margin.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card overflow-hidden">
          <SectionHeading title="Top customers" subtitle="Highest revenue customers in range" />
          {data.topCustomers.length === 0 ? (
            <EmptyState>No customer orders in this range.</EmptyState>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.topCustomers.map((c, index) => (
                <div
                  key={c.email}
                  className="flex items-center justify-between gap-3 px-5 py-3 transition hover:bg-slate-50/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-purple-50 text-xs font-bold text-purple-700">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">{c.name}</p>
                      <p className="truncate text-xs text-slate-500">{c.email}</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold text-slate-900">{formatMoney(c.revenue)}</p>
                    <p className="text-[11px] text-slate-500">
                      {c.orders} orders · last {formatDay(c.lastOrderAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Coupons + Cancellations */}
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="card overflow-hidden">
          <SectionHeading title="Coupon usage" subtitle="Discount codes redeemed in range" />
          {data.couponUsage.length === 0 ? (
            <EmptyState>No coupon codes used in this range.</EmptyState>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.couponUsage.map((c) => (
                <div key={c.code} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                      <Icon name="tag" className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-sm font-bold text-slate-900">{c.code}</span>
                  </div>
                  <div className="text-right text-xs text-slate-600">
                    <span className="block font-bold text-slate-900">{formatMoney(c.discount)} saved</span>
                    {c.orders} {c.orders === 1 ? "order" : "orders"}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card overflow-hidden">
          <SectionHeading
            title="Cancellation reasons"
            subtitle={`${summary.cancelledOrders} cancelled orders worth ${formatMoney(summary.cancelledValue)}`}
          />
          {data.cancellationReasons.length === 0 ? (
            <EmptyState>No cancellations in this range.</EmptyState>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.cancellationReasons.map((c) => (
                <div key={c.reason} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                      <Icon name="cancel" className="h-4 w-4" />
                    </span>
                    <span className="truncate text-sm font-medium text-slate-800">{c.reason}</span>
                  </div>
                  <div className="shrink-0 text-right text-xs text-slate-600">
                    <span className="block font-bold text-slate-900">{c.count} orders</span>
                    {formatMoney(c.value)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Delivery performance */}
      <section className="card overflow-hidden">
        <SectionHeading
          title="Delivery performance"
          subtitle="Fulfilment volume, speed and failures in this range"
          right={
            <div className="flex flex-wrap gap-4 text-xs">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Avg delivery time
                </p>
                <p className="font-bold text-slate-900">
                  {delivery.averageDeliveryHours !== null ? `${delivery.averageDeliveryHours} h` : "—"}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Failed deliveries
                </p>
                <p className={`font-bold ${delivery.failedDeliveries > 0 ? "text-red-700" : "text-slate-900"}`}>
                  {delivery.failedDeliveries}
                </p>
              </div>
            </div>
          }
        />
        <div className="grid gap-6 p-5 lg:grid-cols-3">
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              By delivery method
            </h3>
            <ul className="mt-2.5 space-y-2 text-sm">
              {delivery.byMethod.length === 0 && (
                <li className="text-xs text-slate-500">No deliveries recorded.</li>
              )}
              {delivery.byMethod.map((m) => (
                <li key={m.method} className="flex items-center justify-between gap-2">
                  <span className="truncate text-slate-700">{m.method}</span>
                  <span className="shrink-0 text-right text-xs text-slate-500">
                    {m.orders} orders · <span className="font-semibold text-slate-900">{formatMoney(m.revenue)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              By zone
            </h3>
            <ul className="mt-2.5 space-y-2 text-sm">
              {delivery.byZone.length === 0 && (
                <li className="text-xs text-slate-500">No zones recorded.</li>
              )}
              {delivery.byZone.map((z) => (
                <li key={z.zone} className="flex items-center justify-between gap-2">
                  <span className="truncate text-slate-700">{z.zone}</span>
                  <span className="shrink-0 text-right text-xs text-slate-500">
                    {z.orders} orders · <span className="font-semibold text-slate-900">{formatMoney(z.revenue)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              By rider
            </h3>
            <ul className="mt-2.5 space-y-2 text-sm">
              {delivery.byRider.length === 0 && (
                <li className="text-xs text-slate-500">No riders assigned.</li>
              )}
              {delivery.byRider.map((r) => (
                <li key={r.rider} className="flex items-center justify-between gap-2">
                  <span className="truncate text-slate-700">{r.rider}</span>
                  <span className="shrink-0 text-right text-xs text-slate-500">
                    {r.orders} orders · <span className="font-semibold text-slate-900">{formatMoney(r.revenue)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Payments transactions + Refunds/returns */}
      <div className="grid gap-4 xl:grid-cols-2">
        <section className="card overflow-hidden">
          <SectionHeading title="Refunds & returns" subtitle="After-sales cases in this range" />
          <div className="grid gap-5 p-5 sm:grid-cols-2">
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Refunds</h3>
              <ul className="mt-2.5 space-y-2 text-xs">
                {data.refundSummary.length === 0 && (
                  <li className="text-slate-500">No refunds in this range.</li>
                )}
                {data.refundSummary.map((r) => (
                  <li key={r.status} className="flex justify-between gap-2">
                    <span className="text-slate-600">{statusLabel(r.status)}</span>
                    <span className="font-medium text-slate-900">
                      {r.count} · {formatMoney(r.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Returns</h3>
              <ul className="mt-2.5 space-y-2 text-xs">
                {data.returnSummary.length === 0 && (
                  <li className="text-slate-500">No returns in this range.</li>
                )}
                {data.returnSummary.map((r) => (
                  <li key={r.status} className="flex justify-between gap-2">
                    <span className="text-slate-600">{statusLabel(r.status)}</span>
                    <span className="font-medium text-slate-900">{r.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="card overflow-hidden">
          <SectionHeading title="Customers" subtitle="Audience and loyalty snapshot" />
          <div className="p-5">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Unique customers
                </dt>
                <dd className="mt-0.5 text-2xl font-black text-slate-900">
                  {data.customerSummary.uniqueCustomers}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Repeat customers
                </dt>
                <dd className="mt-0.5 text-2xl font-black text-slate-900">
                  {data.customerSummary.repeatCustomers}
                </dd>
                <p className="text-[11px] text-slate-500">
                  {data.customerSummary.uniqueCustomers > 0
                    ? `${((data.customerSummary.repeatCustomers / data.customerSummary.uniqueCustomers) * 100).toFixed(1)}% repeat rate`
                    : "No customers yet"}
                </p>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  New registrations
                </dt>
                <dd className="mt-0.5 text-2xl font-black text-slate-900">
                  {data.customerSummary.newRegisteredUsers}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Guest / registered
                </dt>
                <dd className="mt-0.5 text-lg font-bold text-slate-900">
                  {data.customerSummary.guestOrders} / {data.customerSummary.registeredOrders}
                </dd>
                <p className="text-[11px] text-slate-500">
                  {summary.salesOrders > 0
                    ? `${((data.customerSummary.guestOrders / summary.salesOrders) * 100).toFixed(1)}% guest orders`
                    : "—"}
                </p>
              </div>
            </dl>
          </div>
        </section>
      </div>

      {/* Inventory health */}
      <section className="card overflow-hidden">
        <SectionHeading
          title="Inventory health"
          subtitle="Stock valuation, alerts and slow-moving products"
          right={
            <div className="flex flex-wrap gap-4 text-xs">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Valuation
                </p>
                <p className="font-bold text-slate-900">{formatMoney(inventory.valuation)}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Low / out
                </p>
                <p className="font-bold text-slate-900">
                  {inventory.lowStockCount} / {inventory.outOfStockCount}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Dead stock
                </p>
                <p className={inventory.deadStockCount > 0 ? "font-bold text-amber-700" : "font-bold text-slate-900"}>
                  {inventory.deadStockCount}
                </p>
              </div>
            </div>
          }
        />
        <div className="grid gap-6 p-5 lg:grid-cols-2">
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Low stock variants
            </h3>
            {inventory.lowStockItems.length === 0 ? (
              <p className="mt-2 text-xs text-emerald-700">All active variants are well stocked.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 text-xs">
                {inventory.lowStockItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className="font-medium text-slate-900">{item.productName}</span>{" "}
                      <span className="text-slate-500">
                        {item.title} · {item.sku}
                      </span>
                    </span>
                    <span
                      className={`shrink-0 font-bold ${
                        item.stockQuantity <= 0 ? "text-red-700" : "text-amber-700"
                      }`}
                    >
                      {item.stockQuantity} / {item.lowStockThreshold}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Slow movers
            </h3>
            {inventory.slowMovers.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">No active products to evaluate.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 text-xs">
                {inventory.slowMovers.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <span className="min-w-0">
                      <span className="font-medium text-slate-900">{p.name}</span>{" "}
                      <span className="font-mono text-slate-500">{p.sku}</span>
                    </span>
                    <span className="shrink-0 text-slate-500">
                      {p.salesCount} sold · {p.viewCount} views
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Daily detail table */}
      <section className="card overflow-hidden">
        <SectionHeading
          title="Daily breakdown"
          subtitle="Every day in the selected range"
          right={
            <span className="text-xs font-medium text-slate-500">
              Net {formatMoney(summary.netRevenue)}
            </span>
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-slate-100 bg-slate-50/60 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-5 py-2.5">Day</th>
                <th scope="col" className="px-3 py-2.5 text-right">Orders</th>
                <th scope="col" className="px-3 py-2.5 text-right">Gross</th>
                <th scope="col" className="px-3 py-2.5 text-right">Discounts</th>
                <th scope="col" className="px-3 py-2.5 text-right">Tax</th>
                <th scope="col" className="px-3 py-2.5 text-right">Delivery</th>
                <th scope="col" className="px-3 py-2.5 text-right">Refunds</th>
                <th scope="col" className="px-5 py-2.5 text-right">Net</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.daily.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-slate-500">
                    No sales recorded in this range.
                  </td>
                </tr>
              )}
              {data.daily.map((d) => (
                <tr key={d.date} className="transition hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-5 py-2.5 text-xs font-medium text-slate-700">
                    {shortDay(d.date)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-700">{d.orders}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-700">
                    {formatMoney(d.grossSales)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-600">
                    {formatMoney(d.discounts)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-600">
                    {formatMoney(d.tax)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-600">
                    {formatMoney(d.deliveryFees)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-rose-600">
                    {formatMoney(d.refunds)}
                  </td>
                  <td className="whitespace-nowrap px-5 py-2.5 text-right font-bold text-slate-900">
                    {formatMoney(d.netRevenue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
