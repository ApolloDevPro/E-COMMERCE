"use client";

import { apiJson } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { useCallback, useEffect, useState } from "react";
import { Banner, errMessage } from "./ui";
import type { SellerDashboardData, SellerOwn, SellerTab } from "./types";

const ORDER_BADGE: Record<string, string> = {
  PENDING: "bg-slate-100 text-slate-700",
  AWAITING_PAYMENT: "bg-slate-100 text-slate-700",
  CONFIRMED: "bg-sky-100 text-sky-800",
  PROCESSING: "bg-indigo-100 text-indigo-800",
  PACKED: "bg-violet-100 text-violet-800",
  DISPATCHED: "bg-amber-100 text-amber-800",
  OUT_FOR_DELIVERY: "bg-amber-100 text-amber-800",
  DELIVERED: "bg-emerald-100 text-emerald-700",
  COMPLETED: "bg-emerald-100 text-emerald-700",
  CANCELLED: "bg-red-100 text-red-700",
  DELIVERY_FAILED: "bg-red-100 text-red-700",
  RETURNED: "bg-orange-100 text-orange-800",
  REFUNDED: "bg-red-100 text-red-700",
};

export function orderBadge(status: string): string {
  return ORDER_BADGE[status] ?? "bg-slate-100 text-slate-700";
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold text-slate-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export default function SellerDashboard({
  seller,
  onNavigate,
}: {
  seller: SellerOwn;
  onNavigate: (tab: SellerTab) => void;
}) {
  const [data, setData] = useState<SellerDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await apiJson<SellerDashboardData>("/api/seller/dashboard"));
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return <p className="text-sm text-slate-500">Loading your dashboard…</p>;
  }
  if (error && !data) {
    return (
      <div className="space-y-3">
        <Banner tone="error">{error}</Banner>
        <button type="button" className="btn-secondary" onClick={() => void load()}>
          Retry
        </button>
      </div>
    );
  }
  if (!data) return null;

  const currency = "UGX";

  return (
    <div className="space-y-6">
      {seller.status === "APPROVED" && !seller.agreementCurrent && (
        <Banner tone="warning">
          A newer version of the seller agreement is available. Please review and accept it from
          the banner above to keep submitting products.
        </Banner>
      )}
      {seller.status === "APPROVED" && !seller.payoutAccount?.verified && (
        <Banner tone="warning">
          Your payout account is not verified yet.{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => onNavigate("payoutAccount")}
          >
            Set up your payout account
          </button>{" "}
          to receive earnings.
        </Banner>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Available balance"
          value={formatMoney(data.balance, currency)}
          hint={`Pending clearance: ${formatMoney(data.pendingClearance, currency)}`}
        />
        <Stat
          label="Lifetime net earnings"
          value={formatMoney(data.sales.lifetimeNet, currency)}
          hint={`Delivered: ${formatMoney(data.sales.deliveredNet, currency)}`}
        />
        <Stat
          label="Lifetime sales"
          value={formatMoney(data.sales.lifetimeSales, currency)}
          hint={`Commission: ${formatMoney(data.sales.lifetimeCommission, currency)}`}
        />
        <Stat
          label="Open payout requests"
          value={String(data.openPayoutCount)}
          hint="Requests moving through finance review and payment"
        />
        <Stat
          label="Orders"
          value={String(data.orders.total)}
          hint={`${data.orders.needsAction} need action · ${data.orders.inTransit} in transit · ${data.orders.delivered} completed`}
        />
        <Stat
          label="Products"
          value={`${data.products.active} active / ${data.products.total}`}
          hint={`${data.products.pendingApproval} pending approval · ${data.products.rejected} rejected`}
        />
        <Stat
          label="Customer rating"
          value={data.rating.count > 0 ? `${data.rating.average.toFixed(1)} / 5` : "No ratings yet"}
          hint={`${data.rating.count} product review${data.rating.count === 1 ? "" : "s"}`}
        />
        <Stat
          label="In-progress earnings"
          value={formatMoney(data.sales.inProgressNet, currency)}
          hint={`${data.sales.inProgressOrders} active order${data.sales.inProgressOrders === 1 ? "" : "s"}`}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" onClick={() => onNavigate("products")}>
          Add or manage products
        </button>
        <button type="button" className="btn-secondary" onClick={() => onNavigate("orders")}>
          View orders
        </button>
        <button type="button" className="btn-secondary" onClick={() => onNavigate("earnings")}>
          Earnings &amp; payouts
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Low stock alerts</h2>
            <button
              type="button"
              className="text-xs font-semibold text-orange-600 hover:text-orange-700"
              onClick={() => onNavigate("inventory")}
            >
              Manage inventory
            </button>
          </div>
          {data.lowStock.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">All active variants are above their low-stock threshold.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {data.lowStock.map((item) => (
                <li key={item.variantId} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium text-slate-800">{item.productName}</p>
                    <p className="text-xs text-slate-500">
                      {item.title} · {item.sku}
                    </p>
                  </div>
                  <span className="badge bg-red-100 text-red-700">
                    {item.stockQuantity} left (min {item.lowStockThreshold})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Recent orders</h2>
            <button
              type="button"
              className="text-xs font-semibold text-orange-600 hover:text-orange-700"
              onClick={() => onNavigate("orders")}
            >
              View all
            </button>
          </div>
          {data.recentOrders.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No orders yet. Approved products will start appearing in the marketplace.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {data.recentOrders.map((order) => (
                <li key={order.id} className="flex items-center justify-between gap-2 py-2">
                  <div>
                    <p className="font-medium text-slate-800">
                      {order.code} · {order.customer.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {order.order.orderNumber} · {formatDate(order.createdAt)} ·{" "}
                      {order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s)
                    </p>
                  </div>
                  <div className="text-right">
                    <span className={`badge ${orderBadge(order.status)}`}>{order.statusLabel}</span>
                    <p className="mt-1 text-xs font-semibold text-slate-700">
                      {formatMoney(order.grandTotal, order.currency)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
