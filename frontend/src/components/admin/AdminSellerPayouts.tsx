"use client";

import { apiJson } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Banner, Field, FormError, Modal, SubmitButton, errMessage } from "@/components/seller/ui";
import type { AdminPaginated, AdminPayoutRow } from "./seller-admin-types";

const PAYOUT_STATUS_BADGE: Record<string, string> = {
  REQUESTED: "bg-amber-100 text-amber-800",
  APPROVED: "bg-sky-100 text-sky-800",
  PROCESSING: "bg-indigo-100 text-indigo-800",
  PAID: "bg-emerald-100 text-emerald-700",
  REJECTED: "bg-red-100 text-red-700",
  FAILED: "bg-red-100 text-red-700",
};

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "REQUESTED", label: "Requested" },
  { value: "APPROVED", label: "Approved" },
  { value: "PROCESSING", label: "Processing" },
  { value: "PAID", label: "Paid" },
  { value: "REJECTED", label: "Rejected" },
  { value: "FAILED", label: "Failed" },
];

type DecisionAction = {
  action: string;
  label: string;
  requiresNote: boolean;
  tone: "primary" | "secondary" | "danger";
};

function actionsForPayout(status: string): DecisionAction[] {
  switch (status) {
    case "REQUESTED":
      return [
        { action: "APPROVE", label: "Approve payout", requiresNote: false, tone: "primary" },
        { action: "REJECT", label: "Reject payout", requiresNote: true, tone: "danger" },
      ];
    case "APPROVED":
      return [
        { action: "PROCESS", label: "Mark processing", requiresNote: false, tone: "secondary" },
        { action: "MARK_PAID", label: "Mark paid", requiresNote: false, tone: "primary" },
        { action: "REJECT", label: "Reject payout", requiresNote: true, tone: "danger" },
        { action: "MARK_FAILED", label: "Mark failed", requiresNote: true, tone: "danger" },
      ];
    case "PROCESSING":
      return [
        { action: "MARK_PAID", label: "Mark paid", requiresNote: false, tone: "primary" },
        { action: "MARK_FAILED", label: "Mark failed", requiresNote: true, tone: "danger" },
      ];
    default:
      return [];
  }
}

function payoutStatusLabel(status: string): string {
  return status
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function snapshotText(value: unknown): string {
  if (!value || typeof value !== "object") return "—";
  const snapshot = value as Record<string, unknown>;
  const parts = ["provider", "accountName", "accountNumber", "branchName"]
    .map((key) => snapshot[key])
    .filter((part): part is string => typeof part === "string" && part.trim() !== "")
    .map((part) => part.replaceAll("_", " ").toLowerCase());
  return parts.length > 0 ? parts.join(" · ") : "—";
}

export default function AdminSellerPayouts() {
  const [items, setItems] = useState<AdminPayoutRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [decision, setDecision] = useState<{
    payout: AdminPayoutRow;
    action: DecisionAction;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "10" });
      if (status) qs.set("status", status);
      const data = await apiJson<AdminPaginated<AdminPayoutRow>>(
        `/api/admin/seller-payouts?${qs.toString()}`,
      );
      setItems(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, status]);

  useEffect(() => {
    void load();
  }, [load]);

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
        <p className="pb-2 text-xs text-slate-500">{total} payout request(s)</p>
      </div>

      {error && <Banner tone="error">{error}</Banner>}
      {notice && <Banner tone="success">{notice}</Banner>}

      {loading && items.length === 0 ? (
        <p className="text-sm text-slate-500">Loading seller payouts…</p>
      ) : items.length === 0 ? (
        <div className="card p-6 text-sm text-slate-500">
          No seller payout requests match this filter.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((payout) => {
            const actions = actionsForPayout(payout.status);
            return (
              <article key={payout.id} className="card p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-900">{payout.seller.businessName}</h3>
                      <span
                        className={`badge ${PAYOUT_STATUS_BADGE[payout.status] ?? "bg-slate-100 text-slate-700"}`}
                      >
                        {payoutStatusLabel(payout.status)}
                      </span>
                      <span className="font-mono text-xs text-slate-500">{payout.reference}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {formatMoney(payout.amount, payout.currency)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Payout to: {snapshotText(payout.accountSnapshot)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Requested {formatDate(payout.createdAt)}
                      {payout.decidedAt ? ` · decided ${formatDate(payout.decidedAt)}` : ""}
                      {payout.processedAt ? ` · processed ${formatDate(payout.processedAt)}` : ""}
                    </p>
                    {payout.sellerNote && (
                      <p className="mt-1 text-xs text-slate-600">Seller note: {payout.sellerNote}</p>
                    )}
                    {payout.adminNote && (
                      <p className="mt-1 text-xs text-slate-600">Admin note: {payout.adminNote}</p>
                    )}
                    {payout.failureReason && (
                      <p className="mt-1 text-xs text-red-700">Failure: {payout.failureReason}</p>
                    )}
                  </div>
                  {actions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {actions.map((action) => (
                        <button
                          key={action.action}
                          type="button"
                          className={
                            action.tone === "primary"
                              ? "btn-primary"
                              : action.tone === "danger"
                                ? "btn-secondary border-red-200 text-red-700 hover:bg-red-50"
                                : "btn-secondary"
                          }
                          onClick={() => setDecision({ payout, action })}
                        >
                          {action.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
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

      {decision && (
        <PayoutDecisionModal
          payout={decision.payout}
          action={decision.action}
          onClose={() => setDecision(null)}
          onDone={(message) => {
            setDecision(null);
            setNotice(message);
            void load();
          }}
        />
      )}
    </div>
  );
}

function PayoutDecisionModal({
  payout,
  action,
  onClose,
  onDone,
}: {
  payout: AdminPayoutRow;
  action: DecisionAction;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/admin/seller-payouts/${payout.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: action.action, note: note.trim() || null }),
      });
      onDone(
        `Payout ${payout.reference}: ${action.label.toLowerCase()} applied. The seller was notified.`,
      );
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title={`${action.label} · ${payout.reference}`}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">
          {payout.seller.businessName} requested{" "}
          <b>{formatMoney(payout.amount, payout.currency)}</b> to{" "}
          {snapshotText(payout.accountSnapshot)}.
        </p>
        {["REJECT", "MARK_FAILED"].includes(action.action) && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Rejecting or failing this payout returns the amount to the seller&apos;s available
            balance.
          </p>
        )}
        <Field
          label={action.requiresNote ? "Reason / note (required)" : "Note (optional)"}
          hint="Shared with the seller in their notifications."
        >
          <textarea
            className="input min-h-20"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            required={action.requiresNote}
            minLength={action.requiresNote ? 4 : undefined}
            maxLength={500}
            placeholder={
              action.requiresNote
                ? "e.g. Account number does not match the account name"
                : "e.g. Payment batch #123 sent to MTN"
            }
          />
        </Field>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <SubmitButton busy={busy} variant={action.tone === "danger" ? "danger" : "primary"}>
            Confirm {action.label.toLowerCase()}
          </SubmitButton>
        </div>
      </form>
    </Modal>
  );
}
