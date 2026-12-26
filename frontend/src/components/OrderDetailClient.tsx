"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import {
  statusBadgeClass,
  statusLabel,
  type OrderView,
  type PaymentView,
  type ReturnView,
} from "@/lib/commerce-types";

function PaymentInstructionsPanel({
  payment,
  onSimulate,
  simulating,
}: {
  payment: PaymentView;
  onSimulate: (reference: string) => void;
  simulating: string | null;
}) {
  if (payment.status !== "PENDING" || !payment.instructions) return null;
  return (
    <div className="mt-2 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm">
      <p className="font-semibold text-slate-900">{payment.instructions.title}</p>
      <p className="mt-0.5 text-xs text-slate-600">
        Reference <span className="font-mono font-semibold">{payment.reference}</span> ·{" "}
        {formatMoney(payment.amount, payment.currency)}
      </p>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-slate-700">
        {payment.instructions.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {payment.devSimulate && (
        <button
          type="button"
          disabled={simulating === payment.reference}
          onClick={() => onSimulate(payment.reference)}
          className="btn-primary mt-3 px-3 py-1.5 text-xs"
        >
          {simulating === payment.reference ? "Processing..." : "Simulate successful payment"}
        </button>
      )}
    </div>
  );
}

export default function OrderDetailClient({
  initial,
  token,
  authed,
}: {
  initial: OrderView;
  token: string | null;
  authed: boolean;
}) {
  const router = useRouter();
  const [order, setOrder] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [simulating, setSimulating] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [cancelReason, setCancelReason] = useState("");
  const [showCancel, setShowCancel] = useState(false);

  const [showReturn, setShowReturn] = useState(false);
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});
  const [returnReason, setReturnReason] = useState("");
  const [returnDescription, setReturnDescription] = useState("");

  async function refresh() {
    try {
      const url = authed
        ? `/api/orders/${encodeURIComponent(order.orderNumber)}`
        : `/api/orders/track/${encodeURIComponent(order.orderNumber)}?token=${encodeURIComponent(token ?? "")}`;
      const data = await apiJson<OrderView>(url);
      setOrder(data);
      router.refresh();
    } catch {
      // keep the current view if refresh fails
    }
  }

  async function simulatePayment(reference: string) {
    setSimulating(reference);
    setError(null);
    setMessage(null);
    try {
      const result = await apiJson<{ latePayment?: boolean; flaggedForRefund?: boolean }>(
        `/api/payments/${encodeURIComponent(reference)}/simulate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(authed ? {} : { guestToken: token }),
        },
      );
      setMessage(
        result.latePayment
          ? "Payment received after cancellation — a refund has been requested."
          : result.flaggedForRefund
            ? "Payment received, but this order had already been paid. A refund has been requested."
            : "Payment received! Your order is confirmed.",
      );
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not complete the payment.");
    } finally {
      setSimulating(null);
    }
  }

  async function payNow() {
    setBusy("pay");
    setError(null);
    setMessage(null);
    try {
      await apiJson("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id, guestToken: authed ? undefined : token }),
      });
      setMessage("Payment initiated. Follow the instructions below.");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start a payment.");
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
      await apiJson(`/api/orders/${order.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason || null, token: authed ? undefined : token }),
      });
      setMessage("Your order has been cancelled.");
      setShowCancel(false);
      setCancelReason("");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not cancel this order.");
    } finally {
      setBusy(null);
    }
  }

  async function submitReturn(event: FormEvent) {
    event.preventDefault();
    setBusy("return");
    setError(null);
    setMessage(null);
    const items = Object.entries(returnQuantities)
      .filter(([, qty]) => qty > 0)
      .map(([orderItemId, quantity]) => ({ orderItemId, quantity }));
    if (items.length === 0) {
      setError("Choose at least one item and quantity to return.");
      setBusy(null);
      return;
    }
    try {
      const created = await apiJson<ReturnView>("/api/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          reason: returnReason,
          description: returnDescription || null,
          items,
          guestToken: authed ? undefined : token,
        }),
      });
      setMessage(`Return request ${created.reference} submitted. We will review it shortly.`);
      setShowReturn(false);
      setReturnQuantities({});
      setReturnReason("");
      setReturnDescription("");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit the return request.");
    } finally {
      setBusy(null);
    }
  }

  async function cancelReturn(returnId: string) {
    setBusy(`return-${returnId}`);
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/returns/${returnId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel", token: authed ? undefined : token }),
      });
      setMessage("Return request cancelled.");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not cancel the return request.");
    } finally {
      setBusy(null);
    }
  }

  const currency = order.currency;
  const payable =
    ["PENDING", "AWAITING_PAYMENT"].includes(order.status) &&
    order.paymentMethod !== "CASH_ON_DELIVERY" &&
    order.paymentStatus !== "SUCCESSFUL";
  const openReturns = order.returnRequests;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/orders" className="text-xs font-semibold text-orange-600 hover:text-orange-700">
            &larr; All orders
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Order {order.orderNumber}
          </h1>
          <p className="mt-1 text-sm text-slate-500">Placed {formatDate(order.placedAt)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`badge ${statusBadgeClass(order.status)}`}>{order.statusLabel}</span>
          <span className={`badge ${statusBadgeClass(order.paymentStatus)}`}>
            Payment: {statusLabel(order.paymentStatus)}
          </span>
        </div>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="card overflow-hidden">
            <h2 className="border-b border-slate-100 px-5 py-4 text-sm font-bold text-slate-900">
              Items
            </h2>
            <ul className="divide-y divide-slate-100">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                    {item.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.image} alt={item.productName} className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/products/${item.productSlug}`}
                      className="line-clamp-1 text-sm font-semibold text-slate-900 hover:text-orange-600"
                    >
                      {item.productName}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {item.variantTitle !== "Default" ? `${item.variantTitle} · ` : ""}
                      Qty {item.quantity} · {formatMoney(item.unitPrice, currency)} each
                    </p>
                    {item.returnedQuantity > 0 && (
                      <p className="text-xs text-amber-700">{item.returnedQuantity} returned</p>
                    )}
                  </div>
                  <p className="text-sm font-bold text-slate-900">
                    {formatMoney(item.lineTotal, currency)}
                  </p>
                </li>
              ))}
            </ul>
          </section>

          {order.payments.length > 0 && (
            <section className="card p-5">
              <h2 className="text-sm font-bold text-slate-900">Payments</h2>
              <ul className="mt-3 space-y-3">
                {order.payments.map((p) => (
                  <li key={p.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-mono text-xs text-slate-600">{p.reference}</span>
                      <span className={`badge ${statusBadgeClass(p.status)}`}>
                        {statusLabel(p.status)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {p.methodLabel} · {formatMoney(p.amount, currency)} · {formatDate(p.createdAt)}
                    </p>
                    {p.failureReason && (
                      <p className="mt-1 text-xs text-red-600">{p.failureReason}</p>
                    )}
                    <PaymentInstructionsPanel
                      payment={p}
                      onSimulate={(ref) => void simulatePayment(ref)}
                      simulating={simulating}
                    />
                  </li>
                ))}
              </ul>
              {payable && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void payNow()}
                  className="btn-primary mt-4 text-sm"
                >
                  {busy === "pay" ? "Starting payment..." : "Pay now"}
                </button>
              )}
            </section>
          )}

          {order.shipment && (
            <section className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">Delivery tracking</h2>
                <span className={`badge ${statusBadgeClass(order.shipment.status)}`}>
                  {order.shipment.statusLabel}
                </span>
              </div>
              <p className="mt-1 font-mono text-xs text-slate-500">
                Tracking {order.shipment.trackingNumber}
              </p>
              {order.shipment.rider && (
                <p className="mt-1 text-xs text-slate-600">
                  Rider: {order.shipment.rider.fullName} · {order.shipment.rider.phone}
                  {order.shipment.rider.vehiclePlate
                    ? ` · ${order.shipment.rider.vehiclePlate}`
                    : ""}
                </p>
              )}
              {order.shipment.events.length > 0 && (
                <ol className="mt-4 space-y-3 border-l border-slate-200 pl-4">
                  {order.shipment.events.map((event) => (
                    <li key={event.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-orange-500" />
                      <p className="text-sm font-medium text-slate-900">
                        {statusLabel(event.status)}
                      </p>
                      {event.description && (
                        <p className="text-xs text-slate-600">{event.description}</p>
                      )}
                      <p className="text-[11px] text-slate-400">{formatDate(event.createdAt)}</p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}

          {openReturns.length > 0 && (
            <section className="card p-5">
              <h2 className="text-sm font-bold text-slate-900">Return requests</h2>
              <ul className="mt-3 space-y-3">
                {openReturns.map((r) => (
                  <li key={r.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs text-slate-600">{r.reference}</span>
                      <span className={`badge ${statusBadgeClass(r.status)}`}>
                        {statusLabel(r.status)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">{r.reason}</p>
                    {r.description && <p className="text-xs text-slate-500">{r.description}</p>}
                    <p className="mt-1 text-xs text-slate-500">
                      {r.items.map((i) => `${i.productName} × ${i.quantity}`).join(", ")}
                    </p>
                    {r.decisionNote && (
                      <p className="mt-1 text-xs text-slate-600">Note: {r.decisionNote}</p>
                    )}
                    {r.status === "REQUESTED" && (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void cancelReturn(r.id)}
                        className="btn-secondary mt-2 px-3 py-1 text-xs"
                      >
                        {busy === `return-${r.id}` ? "Cancelling..." : "Cancel request"}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {order.statusHistory.length > 0 && (
            <section className="card p-5">
              <h2 className="text-sm font-bold text-slate-900">Order history</h2>
              <ol className="mt-3 space-y-3 border-l border-slate-200 pl-4">
                {order.statusHistory.map((h) => (
                  <li key={h.id} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-slate-300" />
                    <p className="text-sm font-medium text-slate-900">
                      {statusLabel(h.toStatus)}
                    </p>
                    {h.note && <p className="text-xs text-slate-600">{h.note}</p>}
                    <p className="text-[11px] text-slate-400">{formatDate(h.createdAt)}</p>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <div className="card p-5">
            <h2 className="text-sm font-bold text-slate-900">Summary</h2>
            <dl className="mt-3 space-y-2 text-sm">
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
                <dd>
                  {order.totals.deliveryFee <= 0
                    ? "Free"
                    : formatMoney(order.totals.deliveryFee, currency)}
                </dd>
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
              {order.totals.balanceDue > 0 && order.paymentMethod === "CASH_ON_DELIVERY" && (
                <div className="flex justify-between font-semibold text-amber-700">
                  <dt>Due on delivery</dt>
                  <dd>{formatMoney(order.totals.balanceDue, currency)}</dd>
                </div>
              )}
            </dl>
            <p className="mt-3 text-xs text-slate-500">
              Payment method: {order.paymentMethodLabel}
            </p>
          </div>

          <div className="card p-5 text-sm">
            <h2 className="text-sm font-bold text-slate-900">Delivery details</h2>
            {order.shippingAddress ? (
              <address className="mt-2 not-italic text-slate-600">
                {order.shippingAddress.fullName && (
                  <span className="block font-medium text-slate-900">
                    {order.shippingAddress.fullName}
                  </span>
                )}
                <span className="block">{order.shippingAddress.line1}</span>
                {order.shippingAddress.line2 && (
                  <span className="block">{order.shippingAddress.line2}</span>
                )}
                <span className="block">
                  {order.shippingAddress.city}, {order.shippingAddress.district}
                </span>
                {order.shippingAddress.phone && (
                  <span className="mt-1 block">{order.shippingAddress.phone}</span>
                )}
              </address>
            ) : (
              <p className="mt-2 text-slate-500">No address on file.</p>
            )}
            {order.delivery.methodName && (
              <p className="mt-2 text-xs text-slate-500">
                {order.delivery.methodName}
                {order.delivery.zoneName ? ` · ${order.delivery.zoneName}` : ""}
              </p>
            )}
            {order.deliveryInstructions && (
              <p className="mt-2 text-xs text-slate-500">{order.deliveryInstructions}</p>
            )}
            {order.trackingNumber && (
              <p className="mt-2 font-mono text-xs text-slate-500">
                Tracking {order.trackingNumber}
              </p>
            )}
          </div>

          {(order.canCancel || order.canRequestReturn) && (
            <div className="card space-y-3 p-5">
              <h2 className="text-sm font-bold text-slate-900">Order actions</h2>
              {order.canCancel && !showCancel && (
                <button
                  type="button"
                  onClick={() => setShowCancel(true)}
                  className="btn-secondary w-full text-sm text-red-600"
                >
                  Cancel order
                </button>
              )}
              {showCancel && (
                <form onSubmit={cancelOrder} className="space-y-2">
                  <label htmlFor="cancel-reason" className="block text-xs font-medium text-slate-600">
                    Why are you cancelling? (optional)
                  </label>
                  <textarea
                    id="cancel-reason"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    rows={2}
                    className="input"
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy !== null}
                      className="btn-primary flex-1 px-3 py-1.5 text-xs"
                    >
                      {busy === "cancel" ? "Cancelling..." : "Confirm cancellation"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCancel(false)}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      Keep order
                    </button>
                  </div>
                </form>
              )}
              {order.canRequestReturn && !showReturn && (
                <button
                  type="button"
                  onClick={() => setShowReturn(true)}
                  className="btn-secondary w-full text-sm"
                >
                  Request a return
                </button>
              )}
              {!order.canRequestReturn && order.returnEligibleReason && (
                <p className="text-xs text-slate-500">{order.returnEligibleReason}</p>
              )}
              {showReturn && (
                <form onSubmit={submitReturn} className="space-y-3">
                  <p className="text-xs text-slate-500">
                    Return window: {order.returnWindowDays} days from delivery
                    {order.returnDeadline ? ` (until ${formatDate(order.returnDeadline)})` : ""}.
                  </p>
                  <div className="space-y-2">
                    {order.items
                      .filter((i) => i.returnableQuantity > 0)
                      .map((item) => (
                        <div key={item.id} className="rounded-lg border border-slate-200 p-2">
                          <p className="text-xs font-medium text-slate-900">{item.productName}</p>
                          <p className="text-[11px] text-slate-500">
                            {item.variantTitle} · {item.returnableQuantity} returnable
                          </p>
                          <label className="mt-1 flex items-center gap-2 text-xs text-slate-600">
                            Quantity
                            <input
                              type="number"
                              min={0}
                              max={item.returnableQuantity}
                              value={returnQuantities[item.id] ?? 0}
                              onChange={(e) => {
                                const parsed = Number.parseInt(e.target.value, 10);
                                setReturnQuantities((prev) => ({
                                  ...prev,
                                  [item.id]: Number.isFinite(parsed) ? parsed : 0,
                                }));
                              }}
                              className="input w-20 py-1"
                            />
                          </label>
                        </div>
                      ))}
                  </div>
                  <div>
                    <label htmlFor="return-reason" className="mb-1 block text-xs font-medium text-slate-600">
                      Reason
                    </label>
                    <input
                      id="return-reason"
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      required
                      minLength={3}
                      placeholder="e.g. Damaged on arrival"
                      className="input"
                    />
                  </div>
                  <div>
                    <label htmlFor="return-desc" className="mb-1 block text-xs font-medium text-slate-600">
                      Details (optional)
                    </label>
                    <textarea
                      id="return-desc"
                      value={returnDescription}
                      onChange={(e) => setReturnDescription(e.target.value)}
                      rows={2}
                      className="input"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy !== null}
                      className="btn-primary flex-1 px-3 py-1.5 text-xs"
                    >
                      {busy === "return" ? "Submitting..." : "Submit return request"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReturn(false)}
                      className="btn-secondary px-3 py-1.5 text-xs"
                    >
                      Close
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
