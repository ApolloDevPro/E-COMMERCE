"use client";

import { apiJson } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { orderBadge } from "./SellerDashboard";
import {
  Banner,
  Field,
  FormError,
  Modal,
  SubmitButton,
  errMessage,
  formatAddress,
  uploadImage,
} from "./ui";
import type { Paginated, SellerOrder } from "./types";

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "CONFIRMED", label: "New / confirmed" },
  { value: "PROCESSING", label: "Processing" },
  { value: "PACKED", label: "Packed" },
  { value: "DISPATCHED", label: "Dispatched" },
  { value: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

const HANDOVER_OPTIONS = [
  {
    value: "RIDER_COLLECTION",
    label: "Rider collection",
    hint: "A ShopKart rider picks the parcel up from your address.",
  },
  {
    value: "HUB_DROP_OFF",
    label: "Hub drop-off",
    hint: "Drop the parcel at a ShopKart hub.",
  },
  {
    value: "SELLER_DELIVERY",
    label: "Own delivery",
    hint: "You deliver directly to the customer (destination fee may apply).",
  },
];

type ActionModal =
  | { kind: "handover"; order: SellerOrder }
  | { kind: "deliver"; order: SellerOrder }
  | { kind: "cancel"; order: SellerOrder }
  | null;

export default function SellerOrders() {
  const [items, setItems] = useState<SellerOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [modal, setModal] = useState<ActionModal>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "10" });
      if (status) qs.set("status", status);
      if (appliedSearch) qs.set("search", appliedSearch);
      const data = await apiJson<Paginated<SellerOrder>>(`/api/seller/orders?${qs.toString()}`);
      setItems(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, status, appliedSearch]);

  useEffect(() => {
    void load();
  }, [load]);

  async function advance(order: SellerOrder) {
    const next = order.status === "CONFIRMED" ? "PROCESSING" : "PACKED";
    setBusyId(order.id);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/seller/orders/${order.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      setNotice(`${order.code} marked as ${next === "PROCESSING" ? "processing" : "packed"}.`);
      await load();
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="Status" className="min-w-44">
          <select
            className="input"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        <form
          className="flex flex-1 items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setAppliedSearch(search.trim());
            setPage(1);
          }}
        >
          <Field label="Search orders" className="min-w-52 flex-1">
            <input
              className="input"
              placeholder="Parcel code, order number, customer"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </Field>
          <button type="submit" className="btn-secondary">
            Search
          </button>
        </form>
        <p className="pb-2 text-xs text-slate-500">{total} order(s)</p>
      </div>

      {error && <Banner tone="error">{error}</Banner>}
      {notice && <Banner tone="success">{notice}</Banner>}

      {loading && items.length === 0 ? (
        <p className="text-sm text-slate-500">Loading orders…</p>
      ) : items.length === 0 ? (
        <div className="card p-6 text-sm text-slate-500">
          No seller orders match these filters yet. Orders appear here as soon as a customer checks
          out with one of your products.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((order) => {
            const expanded = expandedId === order.id;
            const canAdvance = order.allowedActions.includes("ADVANCE");
            const canHandover = order.allowedActions.includes("HANDOVER");
            const canDeliver = order.allowedActions.includes("MARK_DELIVERED");
            const canCancel = order.allowedActions.includes("CANCEL");
            const busy = busyId === order.id;
            return (
              <article key={order.id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-900">{order.code}</h3>
                      <span className={`badge ${orderBadge(order.status)}`}>{order.statusLabel}</span>
                      {order.handoverMethodLabel && (
                        <span className="badge bg-slate-100 text-slate-600">
                          {order.handoverMethodLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Master order {order.order.orderNumber} · placed {formatDate(order.createdAt)}
                    </p>
                    <p className="mt-1 text-sm text-slate-700">
                      {order.customer.name} · {order.customer.phone}
                    </p>
                    <p className="text-xs text-slate-500">
                      {order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s) ·{" "}
                      {order.items.map((item) => item.productName).join(", ")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-bold text-slate-900">
                      {formatMoney(order.grandTotal, order.currency)}
                    </p>
                    <p className="text-xs text-slate-500">
                      Net earning {formatMoney(order.netEarning, order.currency)}
                    </p>
                    {order.trackingNumber && (
                      <p className="mt-1 font-mono text-[11px] text-slate-500">
                        {order.trackingNumber}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {canAdvance && (
                    <SubmitButton
                      busy={busy}
                      type="button"
                      onClick={() => void advance(order)}
                    >
                      Mark {order.status === "CONFIRMED" ? "processing" : "packed"}
                    </SubmitButton>
                  )}
                  {canHandover && (
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => setModal({ kind: "handover", order })}
                    >
                      Record parcel handover
                    </button>
                  )}
                  {canDeliver && (
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => setModal({ kind: "deliver", order })}
                    >
                      Mark delivered
                    </button>
                  )}
                  {canCancel && (
                    <button
                      type="button"
                      className="btn-secondary border-red-200 text-red-700 hover:bg-red-50"
                      onClick={() => setModal({ kind: "cancel", order })}
                    >
                      Cancel parcel
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setExpandedId(expanded ? null : order.id)}
                  >
                    {expanded ? "Hide details" : "Details"}
                  </button>
                </div>

                {expanded && (
                  <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 text-sm lg:grid-cols-2">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Items
                      </h4>
                      <ul className="mt-2 space-y-2">
                        {order.items.map((item) => (
                          <li key={item.id} className="flex justify-between gap-3">
                            <span className="text-slate-700">
                              {item.productName}
                              <span className="text-slate-400"> · {item.variantTitle}</span>
                              <span className="text-slate-400"> × {item.quantity}</span>
                            </span>
                            <span className="font-medium text-slate-800">
                              {formatMoney(item.lineTotal, order.currency)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <dl className="mt-3 space-y-1 border-t border-slate-100 pt-2 text-xs">
                        <div className="flex justify-between">
                          <dt className="text-slate-500">Subtotal</dt>
                          <dd>{formatMoney(order.subtotal, order.currency)}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-500">Delivery share</dt>
                          <dd>{formatMoney(order.deliveryFee, order.currency)}</dd>
                        </div>
                        <div className="flex justify-between">
                          <dt className="text-slate-500">Commission</dt>
                          <dd>-{formatMoney(order.commissionTotal, order.currency)}</dd>
                        </div>
                        <div className="flex justify-between font-semibold text-slate-800">
                          <dt>Net earning</dt>
                          <dd>{formatMoney(order.netEarning, order.currency)}</dd>
                        </div>
                      </dl>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                          Delivery
                        </h4>
                        <p className="mt-1 text-slate-700">
                          {order.customer.name} · {order.customer.phone}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatAddress(order.customer.shippingAddress)}
                        </p>
                        {order.order.deliveryInstructions && (
                          <p className="mt-1 text-xs text-slate-500">
                            Instructions: {order.order.deliveryInstructions}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-slate-500">
                          Payment: {order.order.paymentMethod.replaceAll("_", " ").toLowerCase()} ·{" "}
                          {order.order.paymentStatus.replaceAll("_", " ").toLowerCase()}
                        </p>
                      </div>

                      {order.shipment && (
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            Shipment
                          </h4>
                          <p className="mt-1 text-xs text-slate-600">
                            <span className="badge bg-slate-100 text-slate-700">
                              {order.shipment.statusLabel}
                            </span>{" "}
                            <span className="font-mono">{order.shipment.trackingNumber}</span>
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
                            <ul className="mt-2 space-y-1 text-xs text-slate-600">
                              {order.shipment.events.slice(0, 6).map((event) => (
                                <li key={event.id}>
                                  <span className="font-medium">{event.status}</span> —{" "}
                                  {event.description}{" "}
                                  <span className="text-slate-400">
                                    ({formatDate(event.createdAt)})
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      {order.handoverLogs.length > 0 && (
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            Handover log
                          </h4>
                          <ul className="mt-1 space-y-1 text-xs text-slate-600">
                            {order.handoverLogs.map((log) => (
                              <li key={log.id}>
                                {log.methodLabel} · {log.parcelCount} parcel(s) ·{" "}
                                {formatDate(log.createdAt)}
                                {log.note ? ` — ${log.note}` : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <button
            type="button"
            className="btn-secondary"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span className="text-xs text-slate-500">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className="btn-secondary"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </button>
        </div>
      )}

      {modal?.kind === "handover" && (
        <HandoverModal
          order={modal.order}
          onClose={() => setModal(null)}
          onDone={(message) => {
            setModal(null);
            setNotice(message);
            void load();
          }}
        />
      )}
      {modal?.kind === "deliver" && (
        <DeliverModal
          order={modal.order}
          onClose={() => setModal(null)}
          onDone={(message) => {
            setModal(null);
            setNotice(message);
            void load();
          }}
        />
      )}
      {modal?.kind === "cancel" && (
        <CancelOrderModal
          order={modal.order}
          onClose={() => setModal(null)}
          onDone={(message) => {
            setModal(null);
            setNotice(message);
            void load();
          }}
        />
      )}
    </div>
  );
}

function HandoverModal({
  order,
  onClose,
  onDone,
}: {
  order: SellerOrder;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [method, setMethod] = useState<string>(order.handoverMethod ?? "RIDER_COLLECTION");
  const [note, setNote] = useState("");
  const [parcelCount, setParcelCount] = useState("1");
  const [proofUrl, setProofUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onProof(file: File) {
    setUploading(true);
    setError(null);
    try {
      setProofUrl(await uploadImage(file, "sellers"));
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setUploading(false);
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/seller/orders/${order.id}/handover`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method,
          note: note.trim() || null,
          proofUrl: proofUrl.trim() || null,
          parcelCount: Math.max(1, Number(parcelCount) || 1),
        }),
      });
      onDone(`Handover recorded for ${order.code}.`);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={`Record handover · ${order.code}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="label">Handover method</legend>
          {HANDOVER_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={`flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2 text-sm ${
                method === option.value
                  ? "border-orange-400 bg-orange-50"
                  : "border-slate-200 bg-white"
              }`}
            >
              <input
                type="radio"
                name="method"
                className="mt-1"
                value={option.value}
                checked={method === option.value}
                onChange={() => setMethod(option.value)}
              />
              <span>
                <span className="block font-semibold text-slate-800">{option.label}</span>
                <span className="block text-xs text-slate-500">{option.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Parcel count">
            <input
              className="input"
              type="number"
              min={1}
              max={99}
              value={parcelCount}
              onChange={(event) => setParcelCount(event.target.value)}
            />
          </Field>
          <Field label="Handover note (optional)">
            <input
              className="input"
              placeholder="e.g. Handed to rider John"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </Field>
        </div>
        <div>
          <span className="label">Proof photo (optional)</span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn-secondary cursor-pointer">
              {uploading ? "Uploading…" : proofUrl ? "Replace photo" : "Upload photo"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void onProof(file);
                  event.target.value = "";
                }}
              />
            </label>
            {proofUrl && (
              <button
                type="button"
                className="text-xs font-semibold text-slate-500 hover:text-red-600"
                onClick={() => setProofUrl("")}
              >
                Remove photo
              </button>
            )}
          </div>
        </div>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <SubmitButton busy={busy} disabled={uploading}>
            Confirm handover
          </SubmitButton>
        </div>
      </form>
    </Modal>
  );
}

function DeliverModal({
  order,
  onClose,
  onDone,
}: {
  order: SellerOrder;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const isCod = order.order.paymentMethod === "CASH_ON_DELIVERY";
  const [cashReceived, setCashReceived] = useState(String(order.grandTotal));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/seller/orders/${order.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "DELIVERED",
          note: note.trim() || null,
          cashReceived: isCod ? Number(cashReceived) || 0 : null,
        }),
      });
      onDone(`${order.code} marked as delivered.`);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={`Mark delivered · ${order.code}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">
          Confirm you delivered this parcel to {order.customer.name} (
          {formatAddress(order.customer.shippingAddress)}).
        </p>
        {isCod && (
          <Field label={`Cash received (${order.currency})`} hint={`Order total is ${formatMoney(order.grandTotal, order.currency)}.`}>
            <input
              className="input"
              type="number"
              min={0}
              step="0.01"
              value={cashReceived}
              onChange={(event) => setCashReceived(event.target.value)}
            />
          </Field>
        )}
        <Field label="Delivery note (optional)">
          <input
            className="input"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g. Received by customer"
          />
        </Field>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <SubmitButton busy={busy}>Mark delivered</SubmitButton>
        </div>
      </form>
    </Modal>
  );
}

function CancelOrderModal({
  order,
  onClose,
  onDone,
}: {
  order: SellerOrder;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/seller/orders/${order.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      onDone(`${order.code} cancelled. Stock was restored and the customer will be refunded.`);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={`Cancel parcel · ${order.code}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">
          Cancelling this parcel restores stock and refunds the customer for these items. This
          cannot be undone.
        </p>
        <Field label="Reason for cancellation" hint="At least 4 characters. Shared with the customer.">
          <textarea
            className="input min-h-20"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
            minLength={4}
            maxLength={300}
            placeholder="e.g. Item is out of stock"
          />
        </Field>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Keep parcel
          </button>
          <SubmitButton busy={busy} variant="danger">
            Cancel parcel
          </SubmitButton>
        </div>
      </form>
    </Modal>
  );
}
