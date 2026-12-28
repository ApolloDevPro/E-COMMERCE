"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import {
  statusBadgeClass,
  statusLabel,
  type OrderView,
  type RiderAdmin,
} from "@/lib/commerce-types";

export default function AdminOrderDetailClient({
  initial,
  riders,
}: {
  initial: OrderView;
  riders: RiderAdmin[];
}) {
  const [order, setOrder] = useState(initial);
  const [nextStatus, setNextStatus] = useState<string>(initial.allowedNextStatuses[0] ?? "");
  const [note, setNote] = useState("");
  const [riderId, setRiderId] = useState(initial.shipment?.rider?.id ?? "");
  const [cashReceived, setCashReceived] = useState("");
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    try {
      const data = await apiJson<OrderView>(`/api/admin/orders/${order.id}`);
      setOrder(data);
      setNextStatus(data.allowedNextStatuses[0] ?? "");
      setRiderId(data.shipment?.rider?.id ?? "");
    } catch {
      // keep current view
    }
  }

  async function updateStatus(event: FormEvent) {
    event.preventDefault();
    if (!nextStatus) return;
    setBusy("status");
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          note: note || null,
          riderId: riderId || null,
          cashReceived: cashReceived.trim() ? Number(cashReceived) : null,
          notifyCustomer,
        }),
      });
      setMessage(`Order updated to ${statusLabel(nextStatus)}.`);
      setNote("");
      setCashReceived("");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update the order status.");
    } finally {
      setBusy(null);
    }
  }

  async function cancelOrder(event: FormEvent) {
    event.preventDefault();
    setBusy("cancel");
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/admin/orders/${order.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason || null }),
      });
      setMessage("Order cancelled.");
      setCancelReason("");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not cancel the order.");
    } finally {
      setBusy(null);
    }
  }

  const currency = order.currency;
  const shipments =
    order.shipments && order.shipments.length > 0
      ? order.shipments
      : order.shipment
        ? [order.shipment]
        : [];
  const isCod = order.paymentMethod === "CASH_ON_DELIVERY";
  const deliverSelected = nextStatus === "DELIVERED";
  const cancellationAllowed = ["PENDING", "AWAITING_PAYMENT", "CONFIRMED", "PROCESSING", "PACKED"].includes(
    order.status,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin/orders" className="text-xs font-semibold text-orange-600 hover:text-orange-700">
            &larr; All orders
          </Link>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-bold text-slate-900">
            <span className="font-mono">{order.orderNumber}</span>
            <span className={`badge ${statusBadgeClass(order.status)}`}>{order.statusLabel}</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Placed {formatDate(order.placedAt)} · {order.customer.name} · {order.customer.phone} ·{" "}
            {order.customer.email}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Print invoice
          </button>
          <Link href={`/admin/returns?orderId=${order.id}`} className="btn-secondary px-3 py-1.5 text-xs">
            Returns
          </Link>
          <Link href="/admin/payments" className="btn-secondary px-3 py-1.5 text-xs">
            Payments
          </Link>
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <section className="card p-5 print:hidden">
            <h2 className="text-sm font-bold text-slate-900">Update fulfilment</h2>
            {order.allowedNextStatuses.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                No direct status transitions are available for {order.statusLabel.toLowerCase()}.
                {["DELIVERED", "COMPLETED", "RETURN_REQUESTED"].includes(order.status)
                  ? " Returns are handled from the Returns section."
                  : ""}
              </p>
            ) : (
              <form onSubmit={updateStatus} noValidate className="mt-3 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="admin-next-status" className="mb-1 block text-xs font-semibold text-slate-600">
                      New status
                    </label>
                    <select
                      id="admin-next-status"
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="input"
                    >
                      {order.allowedNextStatuses.map((s) => (
                        <option key={s} value={s}>
                          {statusLabel(s)}
                        </option>
                      ))}
                    </select>
                  </div>
                  {riders.length > 0 && (
                    <div>
                      <label htmlFor="admin-rider" className="mb-1 block text-xs font-semibold text-slate-600">
                        Assign rider (optional)
                      </label>
                      <select
                        id="admin-rider"
                        value={riderId}
                        onChange={(e) => setRiderId(e.target.value)}
                        className="input"
                      >
                        <option value="">Unassigned</option>
                        {riders.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.fullName} ({r.phone})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {deliverSelected && isCod && (
                    <div>
                      <label htmlFor="admin-cash" className="mb-1 block text-xs font-semibold text-slate-600">
                        Cash received (UGX)
                      </label>
                      <input
                        id="admin-cash"
                        type="number"
                        min={0}
                        step="0.01"
                        value={cashReceived}
                        onChange={(e) => setCashReceived(e.target.value)}
                        placeholder={String(order.totals.balanceDue || order.totals.grandTotal)}
                        className="input"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
                        Due: {formatMoney(order.totals.balanceDue || order.totals.grandTotal, currency)}
                      </p>
                    </div>
                  )}
                </div>
                <div>
                  <label htmlFor="admin-note" className="mb-1 block text-xs font-semibold text-slate-600">
                    Note (optional)
                  </label>
                  <input
                    id="admin-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="input"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={notifyCustomer}
                    onChange={(e) => setNotifyCustomer(e.target.checked)}
                  />
                  Notify the customer about this update
                </label>
                <button type="submit" disabled={busy !== null} className="btn-primary text-sm">
                  {busy === "status" ? "Updating..." : "Apply status update"}
                </button>
              </form>
            )}
          </section>

          <section className="card overflow-hidden">
            <h2 className="border-b border-slate-100 px-5 py-4 text-sm font-bold text-slate-900">Items</h2>
            <ul className="divide-y divide-slate-100">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">{item.productName}</p>
                    <p className="text-xs text-slate-500">
                      {item.variantTitle} · {item.sku} · Qty {item.quantity}
                      {item.returnedQuantity > 0 ? ` · ${item.returnedQuantity} returned` : ""}
                    </p>
                  </div>
                  <p className="font-semibold text-slate-900">{formatMoney(item.lineTotal, currency)}</p>
                </li>
              ))}
            </ul>
          </section>

          {order.statusHistory.length > 0 && (
            <section className="card p-5">
              <h2 className="text-sm font-bold text-slate-900">Status history</h2>
              <ol className="mt-3 space-y-2 text-sm">
                {order.statusHistory.map((h) => (
                  <li key={h.id} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2 last:border-0">
                    <div>
                      <p className="font-medium text-slate-900">
                        {h.fromStatus ? `${statusLabel(h.fromStatus)} → ` : ""}
                        {statusLabel(h.toStatus)}
                      </p>
                      {h.note && <p className="text-xs text-slate-500">{h.note}</p>}
                    </div>
                    <span className="whitespace-nowrap text-[11px] text-slate-400">
                      {formatDate(h.createdAt)}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {cancellationAllowed && (
            <section className="card p-5">
              <h2 className="text-sm font-bold text-slate-900">Cancel order</h2>
              <form onSubmit={cancelOrder} noValidate className="mt-3 space-y-2">
                <input
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Reason for cancellation (optional)"
                  className="input"
                />
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="btn-secondary text-sm text-red-600"
                >
                  {busy === "cancel" ? "Cancelling..." : "Cancel this order"}
                </button>
              </form>
            </section>
          )}
        </div>

        <aside className="space-y-5">
          <div className="card p-5 text-sm">
            <h2 className="text-sm font-bold text-slate-900">Totals</h2>
            <dl className="mt-3 space-y-2">
              <div className="flex justify-between">
                <dt className="text-slate-600">Subtotal</dt>
                <dd>{formatMoney(order.totals.subtotal, currency)}</dd>
              </div>
              {order.totals.couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <dt>Coupon {order.couponCode ? `(${order.couponCode})` : ""}</dt>
                  <dd>−{formatMoney(order.totals.couponDiscount, currency)}</dd>
                </div>
              )}
              {order.totals.tax > 0 && (
                <div className="flex justify-between">
                  <dt className="text-slate-600">Tax</dt>
                  <dd>{formatMoney(order.totals.tax, currency)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-slate-600">Delivery</dt>
                <dd>{formatMoney(order.totals.deliveryFee, currency)}</dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 font-bold">
                <dt>Total</dt>
                <dd>{formatMoney(order.totals.grandTotal, currency)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Paid</dt>
                <dd>{formatMoney(order.totals.amountPaid, currency)}</dd>
              </div>
              {order.totals.refundedTotal > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <dt>Refunded</dt>
                  <dd>{formatMoney(order.totals.refundedTotal, currency)}</dd>
                </div>
              )}
            </dl>
            <p className="mt-3 text-xs text-slate-500">
              {order.paymentMethodLabel} · {statusLabel(order.paymentStatus)}
            </p>
          </div>

          {order.shippingAddress && (
            <div className="card p-5 text-sm">
              <h2 className="text-sm font-bold text-slate-900">Ship to</h2>
              <address className="mt-2 not-italic text-slate-600">
                <span className="block">{order.shippingAddress.line1}</span>
                {order.shippingAddress.line2 && (
                  <span className="block">{order.shippingAddress.line2}</span>
                )}
                <span className="block">
                  {order.shippingAddress.city}, {order.shippingAddress.district}
                </span>
              </address>
              {order.deliveryInstructions && (
                <p className="mt-2 text-xs text-slate-500">{order.deliveryInstructions}</p>
              )}
            </div>
          )}

          {shipments.length > 0 && (
            <div className="card p-5 text-sm">
              <h2 className="text-sm font-bold text-slate-900">
                Shipments{shipments.length > 1 ? ` (${shipments.length})` : ""}
              </h2>
              <ul className="mt-2 space-y-3">
                {shipments.map((shipment) => {
                  const sub = order.subOrders?.find((s) => s.id === shipment.sellerOrderId);
                  return (
                    <li key={shipment.id} className="rounded-lg border border-slate-200 p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-700">
                          {sub?.seller?.businessName ?? "ShopKart"}
                          {sub ? ` · ${sub.code}` : ""}
                        </p>
                        <span className={`badge ${statusBadgeClass(shipment.status)}`}>
                          {shipment.statusLabel}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-xs text-slate-500">
                        {shipment.trackingNumber}
                      </p>
                      {shipment.rider && (
                        <p className="mt-1 text-xs text-slate-600">
                          {shipment.rider.fullName} · {shipment.rider.phone}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
              <Link href="/admin/shipments" className="mt-3 inline-block text-xs font-semibold text-orange-600">
                Manage shipments &rarr;
              </Link>
            </div>
          )}

          {order.subOrders && order.subOrders.length > 0 && (
            <div className="card p-5 text-sm">
              <h2 className="text-sm font-bold text-slate-900">Seller parcels</h2>
              <ul className="mt-2 space-y-2">
                {order.subOrders.map((sub) => (
                  <li key={sub.id} className="rounded-lg border border-slate-200 p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-slate-800">
                        {sub.seller?.businessName ?? "ShopKart"}
                      </p>
                      <span className={`badge ${statusBadgeClass(sub.status)}`}>
                        {sub.statusLabel}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-slate-500">
                      {sub.code}
                      {sub.trackingNumber ? ` · ${sub.trackingNumber}` : ""}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {formatMoney(sub.grandTotal, sub.currency)} · Commission{" "}
                      {formatMoney(sub.commissionTotal, sub.currency)} · Net{" "}
                      {formatMoney(sub.netEarning, sub.currency)}
                    </p>
                    {sub.handoverMethod && (
                      <p className="mt-1 text-[11px] text-slate-500">
                        Handover: {sub.handoverMethod.replaceAll("_", " ").toLowerCase()}
                        {sub.handedOverAt ? ` · ${formatDate(sub.handedOverAt)}` : ""}
                      </p>
                    )}
                    {sub.cancelReason && (
                      <p className="mt-1 text-[11px] text-red-600">Cancelled: {sub.cancelReason}</p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {order.payments.length > 0 && (
            <div className="card p-5 text-sm">
              <h2 className="text-sm font-bold text-slate-900">Payments</h2>
              <ul className="mt-2 space-y-2">
                {order.payments.map((p) => (
                  <li key={p.id} className="rounded-lg border border-slate-200 p-2">
                    <p className="font-mono text-[11px] text-slate-600">{p.reference}</p>
                    <p className="text-xs text-slate-500">
                      {p.methodLabel} · {formatMoney(p.amount, currency)}
                    </p>
                    <span className={`badge mt-1 ${statusBadgeClass(p.status)}`}>{p.status}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {order.returnRequests.length > 0 && (
            <div className="card p-5 text-sm">
              <h2 className="text-sm font-bold text-slate-900">Returns</h2>
              <ul className="mt-2 space-y-2">
                {order.returnRequests.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate-600">{r.reference}</span>
                    <span className={`badge ${statusBadgeClass(r.status)}`}>{statusLabel(r.status)}</span>
                  </li>
                ))}
              </ul>
              <Link href="/admin/returns" className="mt-3 inline-block text-xs font-semibold text-orange-600">
                Manage returns &rarr;
              </Link>
            </div>
          )}

          {order.refunds.length > 0 && (
            <div className="card p-5 text-sm">
              <h2 className="text-sm font-bold text-slate-900">Refunds</h2>
              <ul className="mt-2 space-y-2">
                {order.refunds.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2">
                    <span>
                      <span className="font-mono text-[11px] text-slate-600">{r.reference}</span>
                      <span className="ml-2 text-xs">{formatMoney(r.amount, currency)}</span>
                    </span>
                    <span className={`badge ${statusBadgeClass(r.status)}`}>{statusLabel(r.status)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
