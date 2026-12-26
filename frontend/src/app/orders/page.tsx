import Link from "next/link";
import { redirect } from "next/navigation";
import { formatDate, formatMoney } from "@/lib/format";
import { serverApiSafe } from "@/lib/server-api";
import { statusBadgeClass, type OrderListResponse } from "@/lib/commerce-types";

export const metadata = { title: "My orders" };
export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const me = await serverApiSafe<{ status: string }>("/api/me");
  if (!me.ok) redirect("/login?next=/orders");

  const result = await serverApiSafe<OrderListResponse>("/api/orders?pageSize=50");
  const orders = result.ok ? result.data.items : [];

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">My orders</h1>
          <p className="mt-1 text-sm text-slate-500">Track deliveries, pay for pending orders and request returns.</p>
        </div>
        <Link href="/orders/track" className="btn-secondary text-sm">
          Track a guest order
        </Link>
      </div>

      {!result.ok && (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{result.message}</p>
      )}

      {result.ok && orders.length === 0 && (
        <div className="card p-8 text-center">
          <h2 className="text-lg font-semibold text-slate-900">No orders yet</h2>
          <p className="mt-1 text-sm text-slate-500">When you place an order it will appear here.</p>
          <Link href="/shop" className="btn-primary mt-4 inline-flex">
            Start shopping
          </Link>
        </div>
      )}

      {orders.length > 0 && (
        <ul className="space-y-3">
          {orders.map((order) => (
            <li key={order.id} className="card p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <Link
                    href={`/orders/${encodeURIComponent(order.orderNumber)}`}
                    className="font-mono text-sm font-bold text-slate-900 hover:text-orange-600"
                  >
                    {order.orderNumber}
                  </Link>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDate(order.placedAt)} · {order.items.length} item(s) ·{" "}
                    {order.paymentMethodLabel}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`badge ${statusBadgeClass(order.status)}`}>{order.statusLabel}</span>
                  <span className="text-sm font-bold text-slate-900">
                    {formatMoney(order.totals.grandTotal, order.currency)}
                  </span>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="line-clamp-1 max-w-xl text-xs text-slate-500">
                  {order.items.map((i) => `${i.productName} × ${i.quantity}`).join(", ")}
                </p>
                <Link
                  href={`/orders/${encodeURIComponent(order.orderNumber)}`}
                  className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                >
                  View details &rarr;
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
