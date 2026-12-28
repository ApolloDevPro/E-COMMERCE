"use client";

import { apiJson } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Banner, Field, FormError, SubmitButton, downloadSellerReport, errMessage } from "./ui";
import type { SellerFinance as FinanceData, SellerPayout } from "./types";

const PAYOUT_BADGE: Record<string, string> = {
  REQUESTED: "bg-amber-100 text-amber-800",
  APPROVED: "bg-sky-100 text-sky-800",
  PROCESSING: "bg-indigo-100 text-indigo-800",
  PAID: "bg-emerald-100 text-emerald-700",
  REJECTED: "bg-red-100 text-red-700",
  FAILED: "bg-red-100 text-red-700",
};

const LEDGER_BADGE: Record<string, string> = {
  ORDER_EARNING: "bg-emerald-100 text-emerald-700",
  PAYOUT: "bg-amber-100 text-amber-800",
  PAYOUT_REVERSAL: "bg-sky-100 text-sky-800",
  REFUND_ADJUSTMENT: "bg-red-100 text-red-700",
};

function payoutStatusLabel(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default function SellerFinance() {
  const [data, setData] = useState<FinanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await apiJson<FinanceData>("/api/seller/finance"));
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function requestPayout(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setPayoutError(null);
    setNotice(null);
    try {
      const payout = await apiJson<SellerPayout>("/api/seller/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: Number(amount), note: note.trim() || null }),
      });
      setNotice(`Payout ${payout.reference} requested for ${formatMoney(payout.amount, payout.currency)}.`);
      setAmount("");
      setNote("");
      await load();
    } catch (err) {
      setPayoutError(errMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function exportReport() {
    setReportBusy(true);
    setReportError(null);
    try {
      await downloadSellerReport({ from: from || undefined, to: to || undefined });
    } catch (err) {
      setReportError(errMessage(err));
    } finally {
      setReportBusy(false);
    }
  }

  if (loading && !data) {
    return <p className="text-sm text-slate-500">Loading earnings…</p>;
  }
  if (error && !data) {
    return <Banner tone="error">{error}</Banner>;
  }
  if (!data) return null;

  const account = data.payoutAccount;
  const openPayout = data.payouts.some((payout) =>
    ["REQUESTED", "APPROVED", "PROCESSING"].includes(payout.status),
  );
  const belowMin = data.balance < data.minPayoutAmount;

  return (
    <div className="space-y-6">
      {error && <Banner tone="error">{error}</Banner>}
      {notice && <Banner tone="success">{notice}</Banner>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Available balance
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatMoney(data.balance, "UGX")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Pending clearance: {formatMoney(data.pendingClearance, "UGX")}
          </p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Lifetime net earned
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatMoney(data.lifetimeNetEarned, "UGX")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            From {data.orderCount} order{data.orderCount === 1 ? "" : "s"}
          </p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Total sales</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatMoney(data.totalSales, "UGX")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Commission: {formatMoney(data.totalCommission, "UGX")}
          </p>
        </div>
        <div className="card p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            Payouts in progress
          </p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {formatMoney(data.pendingPayouts, "UGX")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Minimum request: {formatMoney(data.minPayoutAmount, "UGX")}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="text-sm font-bold text-slate-900">Request a payout</h2>
          {!account?.verified ? (
            <Banner tone="warning">
              Verify your payout account from the Payout account tab before requesting a payout.
            </Banner>
          ) : openPayout ? (
            <Banner tone="info">
              You already have a payout request being processed. You can request another once it is
              completed.
            </Banner>
          ) : (
            <p className="mt-1 text-xs text-slate-500">
              Funds are sent to {account.providerLabel} · {account.accountName} ·{" "}
              {account.accountNumber} after finance approval.
            </p>
          )}
          <form onSubmit={requestPayout} className="mt-4 space-y-3">
            <Field label="Amount (UGX)">
              <input
                className="input"
                type="number"
                min={data.minPayoutAmount}
                max={data.balance}
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                disabled={!account?.verified || openPayout}
                required
              />
            </Field>
            <Field label="Note (optional)">
              <input
                className="input"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                disabled={!account?.verified || openPayout}
                maxLength={300}
              />
            </Field>
            <FormError message={payoutError} />
            {belowMin && account?.verified && !openPayout && (
              <p className="text-xs text-slate-500">
                Your balance is below the minimum payout amount of{" "}
                {formatMoney(data.minPayoutAmount, "UGX")}.
              </p>
            )}
            <SubmitButton
              busy={busy}
              disabled={!account?.verified || openPayout || belowMin}
            >
              Request payout
            </SubmitButton>
          </form>
        </section>

        <section className="card p-5">
          <h2 className="text-sm font-bold text-slate-900">Sales report</h2>
          <p className="mt-1 text-xs text-slate-500">
            Download a CSV of non-cancelled seller orders for any date range (defaults to the last
            30 days).
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="From">
              <input
                className="input"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </Field>
            <Field label="To">
              <input
                className="input"
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </Field>
          </div>
          <FormError message={reportError} />
          <div className="mt-3">
            <SubmitButton type="button" busy={reportBusy} onClick={() => void exportReport()}>
              Export CSV
            </SubmitButton>
          </div>
        </section>
      </div>

      <section className="card p-5">
        <h2 className="text-sm font-bold text-slate-900">Payout history</h2>
        {data.payouts.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">No payout requests yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Reference</th>
                  <th className="py-2 pr-3">Requested</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.payouts.map((payout) => (
                  <tr key={payout.id}>
                    <td className="py-2 pr-3 font-mono text-xs text-slate-600">
                      {payout.reference}
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-500">
                      {formatDate(payout.createdAt)}
                    </td>
                    <td className="py-2 pr-3 font-medium text-slate-800">
                      {formatMoney(payout.amount, payout.currency)}
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`badge ${PAYOUT_BADGE[payout.status] ?? "bg-slate-100 text-slate-700"}`}
                      >
                        {payoutStatusLabel(payout.status)}
                      </span>
                    </td>
                    <td className="py-2 text-xs text-slate-500">
                      {[payout.adminNote, payout.failureReason, payout.sellerNote]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card p-5">
        <h2 className="text-sm font-bold text-slate-900">Earnings ledger</h2>
        {data.ledger.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">
            No ledger entries yet. Earnings are credited when orders are delivered.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Reference</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Balance</th>
                  <th className="py-2">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.ledger.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2 pr-3 text-xs text-slate-500">
                      {formatDate(entry.createdAt)}
                    </td>
                    <td className="py-2 pr-3">
                      <span
                        className={`badge ${LEDGER_BADGE[entry.type] ?? "bg-slate-100 text-slate-700"}`}
                      >
                        {entry.type.replaceAll("_", " ").toLowerCase()}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px] text-slate-500">
                      {entry.reference}
                    </td>
                    <td
                      className={`py-2 pr-3 font-semibold ${
                        entry.amount < 0 ? "text-red-600" : "text-emerald-700"
                      }`}
                    >
                      {entry.amount < 0 ? "-" : "+"}
                      {formatMoney(Math.abs(entry.amount), entry.currency)}
                    </td>
                    <td className="py-2 pr-3 text-xs text-slate-600">
                      {formatMoney(entry.balanceAfter, entry.currency)}
                    </td>
                    <td className="py-2 text-xs text-slate-500">{entry.note ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
