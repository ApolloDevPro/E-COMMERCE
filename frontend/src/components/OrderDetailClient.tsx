"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { apiJson, API_URL, ApiError } from "@/lib/api";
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

  const [showCancelRequest, setShowCancelRequest] = useState(false);
  const [cancelRequestReason, setCancelRequestReason] = useState("");

  const [showReturn, setShowReturn] = useState(false);
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});
  const [returnReason, setReturnReason] = useState("");
  const [returnDescription, setReturnDescription] = useState("");
  const [returnPreferredMethod, setReturnPreferredMethod] = useState<"DROP_OFF" | "PICKUP">("DROP_OFF");
  const [returnScheduledAt, setReturnScheduledAt] = useState("");
  const [returnEvidence, setReturnEvidence] = useState<string[]>([]);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [appealingId, setAppealingId] = useState<string | null>(null);
  const [appealReason, setAppealReason] = useState("");
  const [refundOtpSent, setRefundOtpSent] = useState<Record<string, { maskedEmail: string; devOtp?: string }>>({});
  const [refundOtpCode, setRefundOtpCode] = useState<Record<string, string>>({});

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

  async function requestCancellation(event: FormEvent) {
    event.preventDefault();
    setBusy("cancel-request");
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/orders/${order.orderNumber}/cancel-request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: cancelRequestReason,
          token: authed ? undefined : token,
        }),
      });
      setMessage("Cancellation request submitted. Our team will review it shortly.");
      setShowCancelRequest(false);
      setCancelRequestReason("");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit the cancellation request.");
    } finally {
      setBusy(null);
    }
  }

  async function reorder() {
    setReordering(true);
    setError(null);
    setMessage(null);
    try {
      const query = authed ? "" : `?token=${encodeURIComponent(token ?? "")}`;
      const result = await apiJson<{
        addedCount: number;
        skipped: Array<{ productName: string; reason: string }>;
        message: string;
      }>(`/api/orders/${order.orderNumber}/reorder${query}`, { method: "POST" });
      setMessage(
        result.skipped.length > 0
          ? `${result.message} Skipped: ${result.skipped
              .map((item) => `${item.productName} (${item.reason})`)
              .join(", ")}`
          : result.message,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reorder these items.");
    } finally {
      setReordering(false);
    }
  }

  function receiptUrl() {
    const base = `${API_URL}/api/orders/${encodeURIComponent(order.orderNumber)}/receipt`;
    return authed ? base : `${base}?token=${encodeURIComponent(token ?? "")}`;
  }

  async function uploadEvidence(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingEvidence(true);
    setError(null);
    try {
      for (const file of Array.from(files)) {
        const form = new FormData();
        form.append("file", file);
        const result = await apiJson<{ url: string }>("/api/reviews/upload", {
          method: "POST",
          body: form,
        });
        setReturnEvidence((prev) => [...prev, result.url].slice(0, 5));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not upload the evidence photo.");
    } finally {
      setUploadingEvidence(false);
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
          evidenceUrls: returnEvidence,
          preferredMethod: returnPreferredMethod,
          scheduledAt:
            returnPreferredMethod === "PICKUP" && returnScheduledAt
              ? new Date(returnScheduledAt).toISOString()
              : null,
          items,
          guestToken: authed ? undefined : token,
        }),
      });
      setMessage(`Return request ${created.reference} submitted. We will review it shortly.`);
      setShowReturn(false);
      setReturnQuantities({});
      setReturnReason("");
      setReturnDescription("");
      setReturnEvidence([]);
      setReturnPreferredMethod("DROP_OFF");
      setReturnScheduledAt("");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit the return request.");
    } finally {
      setBusy(null);
    }
  }

  async function submitAppeal(returnId: string) {
    setBusy(`appeal-${returnId}`);
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/returns/${returnId}/appeal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: appealReason, token: authed ? undefined : token }),
      });
      setMessage("Appeal submitted. Our team will review it.");
      setAppealingId(null);
      setAppealReason("");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit the appeal.");
    } finally {
      setBusy(null);
    }
  }

  async function sendRefundOtp(refundId: string) {
    setBusy(`refund-otp-${refundId}`);
    setError(null);
    setMessage(null);
    try {
      const query = authed ? "" : `?token=${encodeURIComponent(token ?? "")}`;
      const result = await apiJson<{
        alreadyVerified?: boolean;
        maskedEmail: string;
        devOtp?: string;
      }>(`/api/refunds/${refundId}/otp${query}`, { method: "POST" });
      if (result.alreadyVerified) {
        setMessage("This refund destination is already verified.");
        await refresh();
        return;
      }
      setRefundOtpSent((prev) => ({
        ...prev,
        [refundId]: { maskedEmail: result.maskedEmail, devOtp: result.devOtp },
      }));
      setMessage(`Verification code sent to ${result.maskedEmail}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send the verification code.");
    } finally {
      setBusy(null);
    }
  }

  async function verifyRefundOtp(refundId: string) {
    setBusy(`refund-verify-${refundId}`);
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/refunds/${refundId}/otp/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: refundOtpCode[refundId] ?? "",
          token: authed ? undefined : token,
        }),
      });
      setMessage("Refund destination verified.");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not verify the code.");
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
  const shipments =
    order.shipments && order.shipments.length > 0
      ? order.shipments
      : order.shipment
        ? [order.shipment]
        : [];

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
          <a
            href={receiptUrl()}
            target="_blank"
            rel="noreferrer"
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Download receipt
          </a>
          <button
            type="button"
            disabled={reordering}
            onClick={() => void reorder()}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            {reordering ? "Adding..." : "Reorder"}
          </button>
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

          {shipments.length > 0 && (
            <section className="card p-5">
              <h2 className="text-sm font-bold text-slate-900">
                Delivery tracking{shipments.length > 1 ? ` (${shipments.length} parcels)` : ""}
              </h2>
              <div className="mt-3 space-y-4">
                {shipments.map((shipment) => {
                  const sub = order.subOrders?.find((s) => s.id === shipment.sellerOrderId);
                  return (
                    <div key={shipment.id} className="rounded-xl border border-slate-200 p-3">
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
                        Tracking {shipment.trackingNumber}
                      </p>
                      {shipment.rider && (
                        <p className="mt-1 text-xs text-slate-600">
                          Rider: {shipment.rider.fullName} · {shipment.rider.phone}
                          {shipment.rider.vehiclePlate
                            ? ` · ${shipment.rider.vehiclePlate}`
                            : ""}
                        </p>
                      )}
                      {shipment.events.length > 0 && (
                        <ol className="mt-3 space-y-3 border-l border-slate-200 pl-4">
                          {shipment.events.map((event) => (
                            <li key={event.id} className="relative">
                              <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-orange-500" />
                              <p className="text-sm font-medium text-slate-900">
                                {statusLabel(event.status)}
                              </p>
                              {event.description && (
                                <p className="text-xs text-slate-600">{event.description}</p>
                              )}
                              <p className="text-[11px] text-slate-400">
                                {formatDate(event.createdAt)}
                              </p>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {order.subOrders && order.subOrders.length > 0 && (
            <section className="card p-5">
              <h2 className="text-sm font-bold text-slate-900">Sold by</h2>
              <ul className="mt-3 space-y-2">
                {order.subOrders.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {sub.seller?.businessName ?? "ShopKart"}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        Parcel {sub.code}
                        {sub.trackingNumber ? ` · Tracking ${sub.trackingNumber}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`badge ${statusBadgeClass(sub.status)}`}>
                        {sub.statusLabel}
                      </span>
                      <p className="mt-1 text-xs text-slate-600">
                        {formatMoney(sub.grandTotal, sub.currency)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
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
                    {r.preferredMethod && (
                      <p className="mt-1 text-xs text-slate-500">
                        Return method: {r.preferredMethod === "PICKUP" ? "Pickup" : "Drop off"}
                        {r.scheduledAt ? ` · ${formatDate(r.scheduledAt)}` : ""}
                        {typeof r.returnShippingCost === "number" && r.returnShippingCost > 0
                          ? ` · Return shipping ${formatMoney(r.returnShippingCost, currency)}`
                          : ""}
                      </p>
                    )}
                    {r.decisionNote && (
                      <p className="mt-1 text-xs text-slate-600">Note: {r.decisionNote}</p>
                    )}
                    {r.appealDecision && (
                      <p className="mt-1 text-xs text-slate-600">
                        Appeal: {statusLabel(r.appealDecision)}
                        {r.appealNote ? ` — ${r.appealNote}` : ""}
                      </p>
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
                    {r.canAppeal && appealingId !== r.id && (
                      <button
                        type="button"
                        onClick={() => setAppealingId(r.id)}
                        className="btn-secondary mt-2 px-3 py-1 text-xs"
                      >
                        Appeal inspection decision
                      </button>
                    )}
                    {appealingId === r.id && (
                      <div className="mt-2 space-y-2">
                        <textarea
                          value={appealReason}
                          onChange={(e) => setAppealReason(e.target.value)}
                          rows={2}
                          placeholder="Explain why you are appealing the inspection result"
                          className="input text-xs"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={busy !== null || appealReason.trim().length < 3}
                            onClick={() => void submitAppeal(r.id)}
                            className="btn-primary px-3 py-1 text-xs"
                          >
                            {busy === `appeal-${r.id}` ? "Submitting..." : "Submit appeal"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAppealingId(null)}
                            className="btn-secondary px-3 py-1 text-xs"
                          >
                            Close
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {order.refunds.length > 0 && (
            <section className="card p-5">
              <h2 className="text-sm font-bold text-slate-900">Refunds</h2>
              <ul className="mt-3 space-y-3">
                {order.refunds.map((refund) => (
                  <li key={refund.id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs text-slate-600">{refund.reference}</span>
                      <span className={`badge ${statusBadgeClass(refund.status)}`}>
                        {statusLabel(refund.status)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-700">
                      {formatMoney(refund.amount, currency)} to {refund.destination}
                    </p>
                    <p className="text-xs text-slate-500">
                      {refund.reason}
                      {refund.destinationVerifiedAt ? " · destination verified" : ""}
                    </p>
                    {!refund.destinationVerifiedAt && refund.status !== "PROCESSED" && refund.status !== "REJECTED" && (
                      <div className="mt-2 space-y-2">
                        {!refundOtpSent[refund.id] ? (
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => void sendRefundOtp(refund.id)}
                            className="btn-secondary px-3 py-1.5 text-xs"
                          >
                            {busy === `refund-otp-${refund.id}`
                              ? "Sending code..."
                              : "Verify refund destination"}
                          </button>
                        ) : (
                          <>
                            <p className="text-xs text-slate-500">
                              Enter the 6-digit code sent to {refundOtpSent[refund.id].maskedEmail}.
                              {refundOtpSent[refund.id].devOtp
                                ? ` (Dev code: ${refundOtpSent[refund.id].devOtp})`
                                : ""}
                            </p>
                            <div className="flex gap-2">
                              <input
                                value={refundOtpCode[refund.id] ?? ""}
                                onChange={(e) =>
                                  setRefundOtpCode((prev) => ({ ...prev, [refund.id]: e.target.value }))
                                }
                                inputMode="numeric"
                                placeholder="000000"
                                className="input w-28 py-1 text-sm"
                              />
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => void verifyRefundOtp(refund.id)}
                                className="btn-primary px-3 py-1.5 text-xs"
                              >
                                {busy === `refund-verify-${refund.id}` ? "Verifying..." : "Verify"}
                              </button>
                            </div>
                          </>
                        )}
                      </div>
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
            {order.taxInvoiceNumber && (
              <p className="mt-1 text-xs text-slate-500">
                Tax invoice: <span className="font-mono">{order.taxInvoiceNumber}</span>
              </p>
            )}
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

          {(order.canCancel ||
            order.canRequestReturn ||
            order.canRequestCancellation ||
            order.cancellation?.status) && (
            <div className="card space-y-3 p-5">
              <h2 className="text-sm font-bold text-slate-900">Order actions</h2>
              {order.cancellation?.status === "REQUESTED" && (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  Cancellation requested {order.cancellation.requestedAt ? formatDate(order.cancellation.requestedAt) : ""} — awaiting review.
                  {order.cancellation.reason ? ` Reason: ${order.cancellation.reason}` : ""}
                </p>
              )}
              {order.cancellation?.status === "REJECTED" && (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  Cancellation request was declined.
                  {order.cancellation.decisionNote ? ` ${order.cancellation.decisionNote}` : ""}
                </p>
              )}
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
              {order.canRequestCancellation && !showCancelRequest && (
                <button
                  type="button"
                  onClick={() => setShowCancelRequest(true)}
                  className="btn-secondary w-full text-sm text-red-600"
                >
                  Request cancellation
                </button>
              )}
              {showCancelRequest && (
                <form onSubmit={requestCancellation} className="space-y-2">
                  <label htmlFor="cancel-request-reason" className="block text-xs font-medium text-slate-600">
                    Reason for cancellation
                  </label>
                  <textarea
                    id="cancel-request-reason"
                    value={cancelRequestReason}
                    onChange={(e) => setCancelRequestReason(e.target.value)}
                    required
                    minLength={3}
                    rows={2}
                    className="input"
                  />
                  <p className="text-[11px] text-slate-500">
                    Cancellations requested after confirmation are reviewed by our team and may take a short while.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={busy !== null}
                      className="btn-primary flex-1 px-3 py-1.5 text-xs"
                    >
                      {busy === "cancel-request" ? "Submitting..." : "Submit cancellation request"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCancelRequest(false)}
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
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <label htmlFor="return-method" className="mb-1 block text-xs font-medium text-slate-600">
                        How will you return the item?
                      </label>
                      <select
                        id="return-method"
                        value={returnPreferredMethod}
                        onChange={(e) => setReturnPreferredMethod(e.target.value as "DROP_OFF" | "PICKUP")}
                        className="input"
                      >
                        <option value="DROP_OFF">Drop off at our store</option>
                        <option value="PICKUP">Arrange a pickup</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="return-schedule" className="mb-1 block text-xs font-medium text-slate-600">
                        {returnPreferredMethod === "PICKUP" ? "Preferred pickup time" : "Preferred drop-off time (optional)"}
                      </label>
                      <input
                        id="return-schedule"
                        type="datetime-local"
                        value={returnScheduledAt}
                        onChange={(e) => setReturnScheduledAt(e.target.value)}
                        required={returnPreferredMethod === "PICKUP"}
                        className="input"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Evidence photos (optional, up to 5)
                    </label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      onChange={(e) => {
                        void uploadEvidence(e.target.files);
                        e.target.value = "";
                      }}
                      className="block w-full text-xs"
                    />
                    {uploadingEvidence && <p className="mt-1 text-xs text-slate-500">Uploading...</p>}
                    {returnEvidence.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {returnEvidence.map((url) => (
                          <div key={url} className="relative">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt="Return evidence" className="h-14 w-14 rounded-lg object-cover" />
                            <button
                              type="button"
                              aria-label="Remove photo"
                              onClick={() => setReturnEvidence((prev) => prev.filter((u) => u !== url))}
                              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-xs text-white"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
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
