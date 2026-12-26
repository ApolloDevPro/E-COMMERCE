"use client";

import { useState, type FormEvent } from "react";
import { API_URL, apiJson, ApiError } from "@/lib/api";
import { formatDate, formatDay, formatMoney } from "@/lib/format";
import {
  statusBadgeClass,
  statusLabel,
  type ReportData,
} from "@/lib/commerce-types";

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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load(nextFrom: string, nextTo: string) {
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (nextFrom) params.set("from", nextFrom);
      if (nextTo) params.set("to", nextTo);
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

  function applyPreset(days: number) {
    const end = new Date();
    const start = new Date(end.getTime() - (days - 1) * 86400000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const nextFrom = fmt(start);
    const nextTo = fmt(end);
    setFrom(nextFrom);
    setTo(nextTo);
    void load(nextFrom, nextTo);
  }

  const csvHref = `${API_URL}/api/admin/reports?format=csv&from=${data.range.fromDate}&to=${data.range.toDate}`;
  const { summary } = data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Insights</p>
          <h1 className="mt-0.5 text-2xl font-bold text-slate-900 sm:text-3xl">Reports</h1>
          <p className="mt-1 text-sm text-slate-500">
            Sales, payments, refunds and inventory performance for {formatDate(data.range.from)} –{" "}
            {formatDate(data.range.to)}.
          </p>
        </div>
        <a href={csvHref} className="btn-secondary text-sm" download>
          Download CSV
        </a>
      </div>

      <form onSubmit={submit} className="card flex flex-wrap items-end gap-3 p-4">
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
        <button type="submit" disabled={busy} className="btn-primary text-sm">
          {busy ? "Loading..." : "Apply range"}
        </button>
        <div className="ml-auto flex flex-wrap gap-1.5">
          {[
            { label: "7 days", days: 7 },
            { label: "30 days", days: 30 },
            { label: "90 days", days: 90 },
          ].map((p) => (
            <button
              key={p.days}
              type="button"
              disabled={busy}
              onClick={() => applyPreset(p.days)}
              className="btn-secondary px-2.5 py-1 text-xs"
            >
              {p.label}
            </button>
          ))}
        </div>
      </form>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Gross sales", value: formatMoney(summary.grossSales) },
          { label: "Net revenue", value: formatMoney(summary.netRevenue) },
          { label: "Orders", value: `${summary.salesOrders} (${summary.totalOrders} total)` },
          { label: "Average order value", value: formatMoney(summary.averageOrderValue) },
          { label: "Discounts", value: formatMoney(summary.discounts) },
          { label: "Tax collected", value: formatMoney(summary.tax) },
          { label: "Delivery fees", value: formatMoney(summary.deliveryFees) },
          { label: "Refunds", value: formatMoney(summary.refunds) },
        ].map((card) => (
          <div key={card.label} className="card p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {card.label}
            </p>
            <p className="mt-1 text-lg font-bold text-slate-900">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4">
          <h2 className="text-sm font-bold text-slate-900">Orders by status</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {data.ordersByStatus.length === 0 && (
              <li className="text-slate-500">No orders in this range.</li>
            )}
            {data.ordersByStatus.map((s) => (
              <li key={s.status} className="flex items-center justify-between gap-2">
                <span className={`badge ${statusBadgeClass(s.status)}`}>{s.label}</span>
                <span className="text-slate-600">
                  {s.count} orders · {formatMoney(s.value)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-4">
          <h2 className="text-sm font-bold text-slate-900">Customers</h2>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Unique customers</dt>
              <dd className="text-lg font-bold text-slate-900">
                {data.customerSummary.uniqueCustomers}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Repeat customers</dt>
              <dd className="text-lg font-bold text-slate-900">
                {data.customerSummary.repeatCustomers}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">New registrations</dt>
              <dd className="font-semibold text-slate-900">
                {data.customerSummary.newRegisteredUsers}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Guest / registered orders</dt>
              <dd className="font-semibold text-slate-900">
                {data.customerSummary.guestOrders} / {data.customerSummary.registeredOrders}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="card overflow-x-auto">
        <h2 className="px-4 pt-4 text-sm font-bold text-slate-900">Daily sales</h2>
        <table className="mt-2 min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-2">Day</th>
              <th className="px-4 py-2 text-right">Orders</th>
              <th className="px-4 py-2 text-right">Gross</th>
              <th className="px-4 py-2 text-right">Discounts</th>
              <th className="px-4 py-2 text-right">Delivery</th>
              <th className="px-4 py-2 text-right">Refunds</th>
              <th className="px-4 py-2 text-right">Net</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.daily.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                  No sales recorded in this range.
                </td>
              </tr>
            )}
            {data.daily.map((d) => (
              <tr key={d.date}>
                <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-600">
                  {formatDay(d.date)}
                </td>
                <td className="px-4 py-2 text-right">{d.orders}</td>
                <td className="px-4 py-2 text-right">{formatMoney(d.grossSales)}</td>
                <td className="px-4 py-2 text-right">{formatMoney(d.discounts)}</td>
                <td className="px-4 py-2 text-right">{formatMoney(d.deliveryFees)}</td>
                <td className="px-4 py-2 text-right">{formatMoney(d.refunds)}</td>
                <td className="px-4 py-2 text-right font-semibold">
                  {formatMoney(d.netRevenue)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4">
          <h2 className="text-sm font-bold text-slate-900">Top products</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {data.topProducts.length === 0 && (
              <li className="text-slate-500">No product sales in this range.</li>
            )}
            {data.topProducts.map((p) => (
              <li key={p.sku} className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-slate-900">{p.productName}</p>
                  <p className="font-mono text-[11px] text-slate-500">{p.sku}</p>
                </div>
                <p className="text-right text-xs text-slate-600">
                  {p.quantity} sold
                  <span className="block font-semibold text-slate-900">
                    {formatMoney(p.revenue)}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-4">
          <h2 className="text-sm font-bold text-slate-900">Category sales</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {data.categorySales.length === 0 && (
              <li className="text-slate-500">No category sales in this range.</li>
            )}
            {data.categorySales.map((c) => (
              <li key={c.categoryName} className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-900">{c.categoryName}</span>
                <span className="text-right text-xs text-slate-600">
                  {c.quantity} sold
                  <span className="block font-semibold text-slate-900">
                    {formatMoney(c.revenue)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4">
          <h2 className="text-sm font-bold text-slate-900">Payments by method</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {data.paymentSummary.length === 0 && (
              <li className="text-slate-500">No payment activity.</li>
            )}
            {data.paymentSummary.map((p) => (
              <li key={p.method} className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-900">{p.label}</span>
                <span className="text-right text-xs text-slate-600">
                  {p.orders} orders · paid {formatMoney(p.paid)}
                  <span className="block text-slate-500">outstanding {formatMoney(p.outstanding)}</span>
                </span>
              </li>
            ))}
          </ul>
          {data.paymentTransactions.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Transactions
              </h3>
              <ul className="mt-2 space-y-1 text-xs">
                {data.paymentTransactions.map((t) => (
                  <li key={`${t.method}-${t.status}`} className="flex justify-between gap-2">
                    <span className="text-slate-600">
                      {t.label} · {statusLabel(t.status)}
                    </span>
                    <span className="text-slate-900">
                      {t.count} · {formatMoney(t.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="card p-4">
          <h2 className="text-sm font-bold text-slate-900">Refunds &amp; returns</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Refunds</h3>
              <ul className="mt-2 space-y-1 text-xs">
                {data.refundSummary.length === 0 && (
                  <li className="text-slate-500">No refunds in this range.</li>
                )}
                {data.refundSummary.map((r) => (
                  <li key={r.status} className="flex justify-between gap-2">
                    <span className="text-slate-600">{statusLabel(r.status)}</span>
                    <span className="text-slate-900">
                      {r.count} · {formatMoney(r.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Returns</h3>
              <ul className="mt-2 space-y-1 text-xs">
                {data.returnSummary.length === 0 && (
                  <li className="text-slate-500">No returns in this range.</li>
                )}
                {data.returnSummary.map((r) => (
                  <li key={r.status} className="flex justify-between gap-2">
                    <span className="text-slate-600">{statusLabel(r.status)}</span>
                    <span className="text-slate-900">{r.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>

      <section className="card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Inventory health</h2>
          <p className="text-xs text-slate-500">
            Valuation {formatMoney(data.inventory.valuation)} · {data.inventory.lowStockCount} low ·{" "}
            {data.inventory.outOfStockCount} out of stock
          </p>
        </div>
        {data.inventory.lowStockItems.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100 text-xs">
            {data.inventory.lowStockItems.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium text-slate-900">{item.productName}</span>{" "}
                  <span className="text-slate-500">
                    {item.title} · {item.sku}
                  </span>
                </span>
                <span
                  className={
                    item.stockQuantity <= 0 ? "font-bold text-red-700" : "font-bold text-amber-700"
                  }
                >
                  {item.stockQuantity} / threshold {item.lowStockThreshold}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
