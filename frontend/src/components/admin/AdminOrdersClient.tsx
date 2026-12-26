"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { API_URL, apiJson, ApiError } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import {
  ORDER_STATUS_OPTIONS,
  statusBadgeClass,
  type OrderListResponse,
} from "@/lib/commerce-types";

export default function AdminOrdersClient({
  initial,
  initialSearch = "",
  initialStatus = "",
  initialPaymentStatus = "",
}: {
  initial: OrderListResponse;
  initialSearch?: string;
  initialStatus?: string;
  initialPaymentStatus?: string;
}) {
  const [prevInitial, setPrevInitial] = useState(initial);
  const [data, setData] = useState(initial);
  const [status, setStatus] = useState(initialStatus);
  const [paymentStatus, setPaymentStatus] = useState(initialPaymentStatus);
  const [search, setSearch] = useState(initialSearch);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setData(initial);
    setStatus(initialStatus);
    setPaymentStatus(initialPaymentStatus);
    setSearch(initialSearch);
    setPage(1);
  }

  function exportCsv() {
    const params = new URLSearchParams({ format: "csv" });
    if (status) params.set("status", status);
    if (paymentStatus) params.set("paymentStatus", paymentStatus);
    if (search.trim()) params.set("search", search.trim());
    window.open(`${API_URL}/api/admin/orders?${params.toString()}`, "_blank", "noopener,noreferrer");
  }

  async function load(next: { page?: number; status?: string; paymentStatus?: string; search?: string }) {
    const nextPage = next.page ?? page;
    const nextStatus = next.status ?? status;
    const nextPayment = next.paymentStatus ?? paymentStatus;
    const nextSearch = next.search ?? search;
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(nextPage), pageSize: "20" });
      if (nextStatus) params.set("status", nextStatus);
      if (nextPayment) params.set("paymentStatus", nextPayment);
      if (nextSearch.trim()) params.set("search", nextSearch.trim());
      const result = await apiJson<OrderListResponse>(`/api/admin/orders?${params.toString()}`);
      setData(result);
      setPage(nextPage);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load orders.");
    } finally {
      setBusy(false);
    }
  }

  function submitFilters(event: FormEvent) {
    event.preventDefault();
    void load({ page: 1 });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Commerce</p>
          <h1 className="mt-0.5 text-2xl font-bold text-slate-900 sm:text-3xl">Orders</h1>
          <p className="mt-1 text-sm text-slate-500">
            Review orders, update fulfilment status and handle cancellations.
          </p>
        </div>
        <button type="button" onClick={exportCsv} className="btn-secondary text-sm">
          Export CSV
        </button>
      </div>

      <form onSubmit={submitFilters} className="card grid gap-3 p-4 sm:grid-cols-4">
        <div>
          <label htmlFor="orders-status" className="mb-1 block text-xs font-semibold text-slate-600">
            Status
          </label>
          <select
            id="orders-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              void load({ page: 1, status: e.target.value });
            }}
            className="input"
          >
            <option value="">All statuses</option>
            {ORDER_STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="orders-payment" className="mb-1 block text-xs font-semibold text-slate-600">
            Payment status
          </label>
          <select
            id="orders-payment"
            value={paymentStatus}
            onChange={(e) => {
              setPaymentStatus(e.target.value);
              void load({ page: 1, paymentStatus: e.target.value });
            }}
            className="input"
          >
            <option value="">All payment states</option>
            {["PENDING", "PROCESSING", "SUCCESSFUL", "FAILED", "CANCELLED", "EXPIRED", "REFUNDED"].map(
              (s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ),
            )}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="orders-search" className="mb-1 block text-xs font-semibold text-slate-600">
            Search
          </label>
          <div className="flex gap-2">
            <input
              id="orders-search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Order number, customer, phone or tracking number"
              className="input"
            />
            <button type="submit" disabled={busy} className="btn-primary shrink-0 text-sm">
              {busy ? "Loading..." : "Search"}
            </button>
          </div>
        </div>
      </form>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="card overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Placed</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3 text-right">Total</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.items.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No orders match these filters.
                </td>
              </tr>
            )}
            {data.items.map((order) => (
              <tr key={order.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/orders/${order.id}`}
                    className="font-mono text-xs font-bold text-orange-600 hover:text-orange-700"
                  >
                    {order.orderNumber}
                  </Link>
                  {order.isGuest && (
                    <span className="ml-2 text-[10px] font-semibold uppercase text-slate-400">Guest</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-900">{order.customer.name}</p>
                  <p className="text-xs text-slate-500">{order.customer.phone}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                  {formatDate(order.placedAt)}
                </td>
                <td className="px-4 py-3">
                  <span className={`badge ${statusBadgeClass(order.status)}`}>{order.statusLabel}</span>
                </td>
                <td className="px-4 py-3">
                  <span className={`badge ${statusBadgeClass(order.paymentStatus)}`}>
                    {order.paymentStatus}
                  </span>
                  <p className="mt-0.5 text-[11px] text-slate-500">{order.paymentMethodLabel}</p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900">
                  {formatMoney(order.totals.grandTotal, order.currency)}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/admin/orders/${order.id}`} className="text-xs font-semibold text-orange-600">
                    Open &rarr;
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm">
        <p className="text-slate-500">
          Page {data.pagination.page} of {data.pagination.totalPages} · {data.pagination.total} orders
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy || page <= 1}
            onClick={() => void load({ page: page - 1 })}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={busy || page >= data.pagination.totalPages}
            onClick={() => void load({ page: page + 1 })}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
