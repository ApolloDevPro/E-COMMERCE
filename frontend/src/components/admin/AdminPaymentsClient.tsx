"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import {
  statusBadgeClass,
  type PaymentMethodValue,
  type PaymentView,
} from "@/lib/commerce-types";

export type AdminPaymentRow = PaymentView & {
  orderNumber: string;
  customerName: string;
  email: string;
  phone: string;
  orderStatus: string;
  orderGrandTotal: number;
};

const PAYMENT_STATUSES = [
  "PENDING",
  "PROCESSING",
  "SUCCESSFUL",
  "FAILED",
  "CANCELLED",
  "EXPIRED",
  "REFUNDED",
];

const PAYMENT_METHODS: Array<{ value: PaymentMethodValue; label: string }> = [
  { value: "MTN_MOBILE_MONEY", label: "MTN Mobile Money" },
  { value: "AIRTEL_MONEY", label: "Airtel Money" },
  { value: "CARD", label: "Card" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "CASH_ON_DELIVERY", label: "Cash on delivery" },
];

export default function AdminPaymentsClient({ initial }: { initial: AdminPaymentRow[] }) {
  const [prevInitial, setPrevInitial] = useState(initial);
  const [rows, setRows] = useState(initial);
  const [status, setStatus] = useState("");
  const [method, setMethod] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setRows(initial);
  }

  async function load(next: { status?: string; method?: string; search?: string }) {
    const s = next.status ?? status;
    const m = next.method ?? method;
    const q = next.search ?? search;
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (s) params.set("status", s);
      if (m) params.set("method", m);
      if (q.trim()) params.set("search", q.trim());
      const qs = params.toString();
      setRows(await apiJson<AdminPaymentRow[]>(`/api/admin/payments${qs ? `?${qs}` : ""}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load payments.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void load({});
  }

  async function verify(payment: AdminPaymentRow, action: "confirm" | "reject") {
    let note: string | null = null;
    if (action === "reject") {
      const input = window.prompt(`Reason for rejecting ${payment.reference}?`, "Payment could not be verified");
      if (input === null) return;
      note = input || null;
    } else if (
      !window.confirm(
        `Confirm that ${formatMoney(payment.amount, payment.currency)} for order ${payment.orderNumber} has been received?`,
      )
    ) {
      return;
    }
    setBusyId(payment.id);
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/admin/payments/${payment.id}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
      });
      setMessage(
        action === "confirm"
          ? `Payment ${payment.reference} confirmed.`
          : `Payment ${payment.reference} rejected.`,
      );
      await load({});
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update the payment.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Finance</p>
        <h1 className="mt-0.5 text-2xl font-bold text-slate-900 sm:text-3xl">Payments</h1>
        <p className="mt-1 text-sm text-slate-500">
          Confirm mobile money and bank payments manually, or reject invalid submissions.
        </p>
      </div>

      <form onSubmit={submit} className="card grid gap-3 p-4 sm:grid-cols-4">
        <div>
          <label htmlFor="pay-status" className="mb-1 block text-xs font-semibold text-slate-600">
            Status
          </label>
          <select
            id="pay-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              void load({ status: e.target.value });
            }}
            className="input"
          >
            <option value="">All statuses</option>
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="pay-method" className="mb-1 block text-xs font-semibold text-slate-600">
            Method
          </label>
          <select
            id="pay-method"
            value={method}
            onChange={(e) => {
              setMethod(e.target.value);
              void load({ method: e.target.value });
            }}
            className="input"
          >
            <option value="">All methods</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="pay-search" className="mb-1 block text-xs font-semibold text-slate-600">
            Search
          </label>
          <div className="flex gap-2">
            <input
              id="pay-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Reference, order number or customer"
              className="input"
            />
            <button type="submit" disabled={busy} className="btn-primary shrink-0 text-sm">
              {busy ? "Loading..." : "Search"}
            </button>
          </div>
        </div>
      </form>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      <div className="card overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No payments found.
                </td>
              </tr>
            )}
            {rows.map((p) => {
              const pending = p.status === "PENDING" || p.status === "PROCESSING";
              return (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-bold text-slate-900">{p.reference}</p>
                    {p.providerTransactionId && (
                      <p className="text-[11px] text-slate-500">{p.providerTransactionId}</p>
                    )}
                    {p.failureReason && (
                      <p className="text-[11px] text-red-600">{p.failureReason}</p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/orders/${p.orderId}`}
                      className="font-mono text-xs font-bold text-orange-600"
                    >
                      {p.orderNumber}
                    </Link>
                    <p className="text-xs text-slate-500">{p.customerName}</p>
                    <p className="text-[11px] text-slate-400">{p.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{p.methodLabel}</td>
                  <td className="px-4 py-3">
                    <span className={`badge ${statusBadgeClass(p.status)}`}>{p.status}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">
                    {formatMoney(p.amount, p.currency)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                    {formatDate(p.createdAt)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {pending ? (
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void verify(p, "confirm")}
                          className="btn-primary px-2.5 py-1 text-xs"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void verify(p, "reject")}
                          className="btn-secondary px-2.5 py-1 text-xs text-red-600"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">
                        {p.processedAt ? formatDate(p.processedAt) : "—"}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
