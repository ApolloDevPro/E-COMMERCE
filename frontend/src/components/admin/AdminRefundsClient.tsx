"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import {
  statusBadgeClass,
  statusLabel,
  type RefundAdminView,
  type RefundStatusValue,
} from "@/lib/commerce-types";

const REFUND_STATUSES: RefundStatusValue[] = [
  "REQUESTED",
  "APPROVED",
  "REJECTED",
  "PROCESSING",
  "PROCESSED",
  "FAILED",
];

export default function AdminRefundsClient({ initial }: { initial: RefundAdminView[] }) {
  const [prevInitial, setPrevInitial] = useState(initial);
  const [rows, setRows] = useState(initial);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setRows(initial);
  }

  async function load(nextStatus?: string) {
    const s = nextStatus ?? status;
    setBusy(true);
    setError(null);
    try {
      const qs = s ? `?status=${s}` : "";
      setRows(await apiJson<RefundAdminView[]>(`/api/admin/refunds${qs}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load refunds.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void load();
  }

  async function decide(refund: RefundAdminView, action: "approve" | "reject" | "process") {
    let note: string | null = null;
    if (action === "reject") {
      const input = window.prompt(`Reason for rejecting refund ${refund.reference}?`, "Refund rejected");
      if (input === null) return;
      note = input || null;
    } else if (action === "process") {
      if (
        !window.confirm(
          `Mark refund ${refund.reference} of ${formatMoney(refund.amount)} as processed?`,
        )
      ) {
        return;
      }
    }
    setBusyId(refund.id);
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/admin/refunds/${refund.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
      });
      setMessage(
        action === "approve"
          ? `Refund ${refund.reference} approved.`
          : action === "reject"
            ? `Refund ${refund.reference} rejected.`
            : `Refund ${refund.reference} marked as processed.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update the refund.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Finance</p>
        <h1 className="mt-0.5 text-2xl font-bold text-slate-900 sm:text-3xl">Refunds</h1>
        <p className="mt-1 text-sm text-slate-500">
          Approve customer refunds and mark them as processed once the money is sent back.
        </p>
      </div>

      <form onSubmit={submit} className="card flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-48 flex-1">
          <label htmlFor="ref-status" className="mb-1 block text-xs font-semibold text-slate-600">
            Status
          </label>
          <select
            id="ref-status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              void load(e.target.value);
            }}
            className="input"
          >
            <option value="">All statuses</option>
            {REFUND_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={busy} className="btn-primary text-sm">
          {busy ? "Loading..." : "Refresh"}
        </button>
      </form>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      <div className="card overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Refund</th>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Reason</th>
              <th className="px-4 py-3">Destination</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                  No refunds found.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="align-top hover:bg-slate-50">
                <td className="px-4 py-3">
                  <p className="font-mono text-xs font-bold text-slate-900">{r.reference}</p>
                  <p className="text-[11px] text-slate-500">{formatDate(r.createdAt)}</p>
                  {r.decisionNote && (
                    <p className="mt-1 max-w-48 text-[11px] text-slate-500">{r.decisionNote}</p>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/orders/${r.orderId}`}
                    className="font-mono text-xs font-bold text-orange-600"
                  >
                    {r.orderNumber}
                  </Link>
                  <p className="text-xs text-slate-600">{r.customerName}</p>
                  <p className="text-[11px] text-slate-400">{r.email}</p>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {r.reason}
                  {r.returnRequest && (
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Return {r.returnRequest.reference}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {r.destination}
                  <p className="text-[11px] text-slate-400">{r.paymentMethod.replaceAll("_", " ")}</p>
                  <p className={`text-[11px] font-semibold ${r.destinationVerifiedAt ? "text-emerald-600" : "text-amber-600"}`}>
                    {r.destinationVerifiedAt ? "Destination verified" : "Customer verification pending"}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <span className={`badge ${statusBadgeClass(r.status)}`}>{statusLabel(r.status)}</span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">
                  {formatMoney(r.amount)}
                  <p className="text-[11px] font-normal text-slate-400">
                    Paid {formatMoney(r.orderAmountPaid)}
                  </p>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <div className="flex flex-col items-end gap-1.5">
                    {r.status === "REQUESTED" && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void decide(r, "approve")}
                          className="btn-primary px-2.5 py-1 text-xs"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void decide(r, "reject")}
                          className="btn-secondary px-2.5 py-1 text-xs text-red-600"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {(r.status === "APPROVED" || r.status === "PROCESSING") && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === r.id || !r.destinationVerifiedAt}
                          title={
                            !r.destinationVerifiedAt
                              ? "The customer must verify the refund destination with an OTP first"
                              : undefined
                          }
                          onClick={() => void decide(r, "process")}
                          className="btn-primary px-2.5 py-1 text-xs disabled:opacity-50"
                        >
                          Mark processed
                        </button>
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void decide(r, "reject")}
                          className="btn-secondary px-2.5 py-1 text-xs text-red-600"
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {["PROCESSED", "REJECTED", "FAILED"].includes(r.status) && (
                      <span className="text-[11px] text-slate-400">
                        {r.processedAt ? formatDate(r.processedAt) : "Closed"}
                      </span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
