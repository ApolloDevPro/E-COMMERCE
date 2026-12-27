"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import {
  statusBadgeClass,
  statusLabel,
  type ReturnStatusValue,
  type ReturnView,
} from "@/lib/commerce-types";

const RETURN_STATUSES: ReturnStatusValue[] = [
  "REQUESTED",
  "APPROVED",
  "REJECTED",
  "RECEIVED",
  "INSPECTED",
  "INSPECTION_FAILED",
  "REFUNDED",
  "COMPLETED",
  "CANCELLED",
];

export default function AdminReturnsClient({
  initial,
  initialOrderId,
}: {
  initial: ReturnView[];
  initialOrderId?: string;
}) {
  const [prevInitial, setPrevInitial] = useState(initial);
  const [rows, setRows] = useState(initial);
  const [status, setStatus] = useState("");
  const [orderId, setOrderId] = useState(initialOrderId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ReturnView | null>(null);
  const [note, setNote] = useState("");
  const [received, setReceived] = useState<Record<string, string>>({});
  const [actionBusy, setActionBusy] = useState(false);

  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setRows(initial);
  }

  async function load(next: { status?: string; orderId?: string }) {
    const s = next.status ?? status;
    const o = next.orderId ?? orderId;
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (s) params.set("status", s);
      if (o.trim()) params.set("orderId", o.trim());
      const qs = params.toString();
      setRows(await apiJson<ReturnView[]>(`/api/admin/returns${qs ? `?${qs}` : ""}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load returns.");
    } finally {
      setBusy(false);
    }
  }

  function submitFilters(event: FormEvent) {
    event.preventDefault();
    void load({});
  }

  async function openReturn(row: ReturnView) {
    setSelectedId(row.id);
    setDetail(row);
    setNote("");
    setReceived(
      Object.fromEntries(row.items.map((item) => [item.id, String(item.quantity)])),
    );
    try {
      const fresh = await apiJson<ReturnView>(`/api/admin/returns/${row.id}`);
      setDetail(fresh);
      setReceived(
        Object.fromEntries(fresh.items.map((item) => [item.id, String(item.quantity)])),
      );
    } catch {
      // keep row data
    }
  }

  async function refreshSelected() {
    if (!selectedId) return;
    try {
      const fresh = await apiJson<ReturnView>(`/api/admin/returns/${selectedId}`);
      setDetail(fresh);
      setReceived(Object.fromEntries(fresh.items.map((item) => [item.id, String(item.quantity)])));
    } catch {
      // ignore
    }
  }

  function runAction(
    path: string,
    method: "PATCH" | "POST",
    body: Record<string, unknown>,
    successText: string,
  ) {
    if (!detail) return;
    setActionBusy(true);
    setError(null);
    setMessage(null);
    apiJson<ReturnView>(path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
      .then(async () => {
        setMessage(successText);
        setNote("");
        await refreshSelected();
        await load({});
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not update the return."))
      .finally(() => setActionBusy(false));
  }

  function decide(action: "approve" | "reject" | "cancel") {
    if (!detail) return;
    if (action === "reject" && !window.confirm(`Reject return ${detail.reference}?`)) return;
    if (action === "cancel" && !window.confirm(`Cancel return ${detail.reference}?`)) return;
    runAction(
      `/api/admin/returns/${detail.id}`,
      "PATCH",
      { action, note: note || null },
      `Return ${action === "approve" ? "approved" : action === "reject" ? "rejected" : "cancelled"}.`,
    );
  }

  function receiveReturn(event: FormEvent) {
    event.preventDefault();
    if (!detail) return;
    runAction(
      `/api/admin/returns/${detail.id}/receive`,
      "POST",
      {
        note: note || null,
        items: detail.items.map((item) => ({
          itemId: item.id,
          receivedQuantity: Number(received[item.id] ?? item.quantity),
        })),
      },
      "Return marked as received.",
    );
  }

  function inspect(passed: boolean) {
    if (!detail) return;
    if (!passed && !window.confirm(`Mark return ${detail.reference} as failed inspection?`)) return;
    runAction(
      `/api/admin/returns/${detail.id}/inspect`,
      "POST",
      { passed, note: note || (passed ? null : "Item failed inspection") },
      passed
        ? "Inspection passed. A refund is ready to be processed."
        : "Inspection failed and the order was restored.",
    );
  }

  function complete() {
    if (!detail) return;
    runAction(
      `/api/admin/returns/${detail.id}/complete`,
      "POST",
      { note: note || null },
      "Return completed.",
    );
  }

  const nextActions: string[] = [];
  if (detail) {
    if (detail.status === "REQUESTED") nextActions.push("decide");
    if (detail.status === "APPROVED") nextActions.push("receive");
    if (detail.status === "RECEIVED") nextActions.push("inspect");
    if (detail.status === "INSPECTED" || detail.status === "REFUNDED") nextActions.push("complete");
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">After-sales</p>
        <h1 className="mt-0.5 text-2xl font-bold text-slate-900 sm:text-3xl">Returns</h1>
        <p className="mt-1 text-sm text-slate-500">
          Approve return requests, receive items, record inspections and close the loop.
        </p>
      </div>

      <form onSubmit={submitFilters} className="card grid gap-3 p-4 sm:grid-cols-3">
        <div>
          <label htmlFor="ret-status" className="mb-1 block text-xs font-semibold text-slate-600">
            Status
          </label>
          <select
            id="ret-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              void load({ status: e.target.value });
            }}
            className="input"
          >
            <option value="">All statuses</option>
            {RETURN_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="ret-order" className="mb-1 block text-xs font-semibold text-slate-600">
            Order ID filter
          </label>
          <div className="flex gap-2">
            <input
              id="ret-order"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="Filter by order ID"
              className="input"
            />
            <button type="submit" disabled={busy} className="btn-primary shrink-0 text-sm">
              {busy ? "Loading..." : "Apply"}
            </button>
          </div>
        </div>
      </form>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="card overflow-x-auto lg:col-span-3">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Return</th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Refund</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                    No return requests match these filters.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => void openReturn(r)}
                  className={`cursor-pointer hover:bg-slate-50 ${selectedId === r.id ? "bg-orange-50" : ""}`}
                >
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-bold text-slate-900">{r.reference}</p>
                    <p className="text-[11px] text-slate-500">{formatDate(r.createdAt)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/orders/${r.orderId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-mono text-xs font-bold text-orange-600"
                    >
                      {r.orderNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <p>{r.customerName}</p>
                    <p className="text-slate-400">{r.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge ${statusBadgeClass(r.status)}`}>{statusLabel(r.status)}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                    {r.refundAmount !== null ? formatMoney(r.refundAmount, r.currency) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-2">
          {!detail ? (
            <div className="card p-6 text-sm text-slate-500">
              Select a return request to review details and process it.
            </div>
          ) : (
            <div className="card space-y-4 p-4 text-sm">
              <div>
                <p className="font-mono text-sm font-bold text-slate-900">{detail.reference}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className={`badge ${statusBadgeClass(detail.status)}`}>
                    {statusLabel(detail.status)}
                  </span>
                  Order{" "}
                  <Link href={`/admin/orders/${detail.orderId}`} className="font-mono font-bold text-orange-600">
                    {detail.orderNumber}
                  </Link>
                </p>
                <p className="mt-2 text-xs text-slate-600">
                  {detail.customerName} · {detail.phone} · {detail.email}
                </p>
              </div>

              <div className="rounded-lg bg-slate-50 p-3 text-xs">
                <p className="font-semibold text-slate-700">Reason: {detail.reason}</p>
                {detail.description && <p className="mt-1 text-slate-600">{detail.description}</p>}
                {detail.evidenceUrls.length > 0 && (
                  <p className="mt-1 text-slate-500">
                    Evidence:{" "}
                    {detail.evidenceUrls.map((url, i) => (
                      <a
                        key={url}
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="mr-2 font-semibold text-orange-600"
                      >
                        Photo {i + 1}
                      </a>
                    ))}
                  </p>
                )}
              </div>

              <ul className="divide-y divide-slate-100 border-y border-slate-100">
                {detail.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                    <div>
                      <p className="font-medium text-slate-900">{item.productName}</p>
                      <p className="text-slate-500">
                        {item.variantTitle} · {item.sku}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">×{item.quantity}</p>
                      <p className="text-slate-500">{formatMoney(item.lineTotal, detail.currency)}</p>
                    </div>
                  </li>
                ))}
              </ul>

              {detail.refundAmount !== null && (
                <p className="text-xs text-slate-600">
                  Refund amount:{" "}
                  <span className="font-bold text-slate-900">
                    {formatMoney(detail.refundAmount, detail.currency)}
                  </span>
                </p>
              )}
              {detail.decisionNote && (
                <p className="text-xs text-slate-600">Decision note: {detail.decisionNote}</p>
              )}
              {detail.inspectedNote && (
                <p className="text-xs text-slate-600">Inspection note: {detail.inspectedNote}</p>
              )}
              {detail.preferredMethod && (
                <p className="text-xs text-slate-600">
                  Return method: {detail.preferredMethod === "PICKUP" ? "Customer pickup requested" : "Customer drop-off"}
                  {detail.scheduledAt ? ` · ${formatDate(detail.scheduledAt)}` : ""}
                  {typeof detail.returnShippingCost === "number" && detail.returnShippingCost > 0
                    ? ` · Shipping fee ${formatMoney(detail.returnShippingCost, detail.currency)}`
                    : ""}
                </p>
              )}
              {detail.appealDecision && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs">
                  <p className="font-semibold text-amber-800">
                    Customer appeal: {detail.appealDecision.replaceAll("_", " ")}
                  </p>
                  {detail.appealNote && <p className="mt-1 text-slate-600">Appeal reason: {detail.appealNote}</p>}
                  {detail.appealDecision === "PENDING" && (
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() =>
                          runAction(
                            `/api/admin/returns/${detail.id}/appeal`,
                            "PATCH",
                            { action: "APPROVE", note: note || null },
                            "Appeal approved.",
                          )
                        }
                        className="btn-primary px-3 py-1.5 text-xs"
                      >
                        Approve appeal
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => {
                          if (!window.confirm("Reject this appeal?")) return;
                          runAction(
                            `/api/admin/returns/${detail.id}/appeal`,
                            "PATCH",
                            { action: "REJECT", note: note || null },
                            "Appeal rejected.",
                          );
                        }}
                        className="btn-secondary px-3 py-1.5 text-xs text-red-600"
                      >
                        Reject appeal
                      </button>
                    </div>
                  )}
                </div>
              )}

              {detail.refunds.length > 0 && (
                <div className="text-xs">
                  <p className="font-semibold text-slate-700">Refunds</p>
                  <ul className="mt-1 space-y-1">
                    {detail.refunds.map((refund) => (
                      <li key={refund.id} className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px]">{refund.reference}</span>
                        <span>{formatMoney(refund.amount, detail.currency)}</span>
                        <span className={`badge ${statusBadgeClass(refund.status)}`}>
                          {statusLabel(refund.status)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <Link href="/admin/refunds" className="mt-1 inline-block font-semibold text-orange-600">
                    Go to refunds &rarr;
                  </Link>
                </div>
              )}

              {nextActions.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <label htmlFor="ret-note" className="block text-xs font-semibold text-slate-600">
                    Note
                  </label>
                  <input
                    id="ret-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional note for the customer"
                    className="input"
                  />

                  {nextActions.includes("decide") && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => decide("approve")}
                        className="btn-primary flex-1 text-sm"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => decide("reject")}
                        className="btn-secondary flex-1 text-sm text-red-600"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => decide("cancel")}
                        className="btn-secondary text-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {nextActions.includes("receive") && (
                    <form onSubmit={receiveReturn} noValidate className="space-y-2">
                      <p className="text-xs font-semibold text-slate-700">Received quantities</p>
                      {detail.items.map((item) => (
                        <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-600">
                            {item.productName} (expected {item.quantity})
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={item.quantity}
                            value={received[item.id] ?? String(item.quantity)}
                            onChange={(e) =>
                              setReceived({ ...received, [item.id]: e.target.value })
                            }
                            className="input w-20 py-1"
                          />
                        </div>
                      ))}
                      <button
                        type="submit"
                        disabled={actionBusy}
                        className="btn-primary w-full text-sm"
                      >
                        Mark as received
                      </button>
                    </form>
                  )}

                  {nextActions.includes("inspect") && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => inspect(true)}
                        className="btn-primary flex-1 text-sm"
                      >
                        Inspection passed
                      </button>
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => inspect(false)}
                        className="btn-secondary flex-1 text-sm text-red-600"
                      >
                        Inspection failed
                      </button>
                    </div>
                  )}

                  {nextActions.includes("complete") && (
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={complete}
                      className="btn-primary w-full text-sm"
                    >
                      Complete return
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
