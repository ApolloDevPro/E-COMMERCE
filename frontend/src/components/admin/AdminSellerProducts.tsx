"use client";

import { apiJson } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { approvalBadge, approvalLabel, productStatusBadge } from "@/components/seller/SellerProducts";
import { Banner, Field, FormError, Modal, SubmitButton, errMessage } from "@/components/seller/ui";
import type { AdminPaginated, AdminSellerProductRow } from "./seller-admin-types";

const APPROVAL_FILTERS = [
  { value: "PENDING", label: "Pending review" },
  { value: "ALL", label: "All approval states" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "NOT_SUBMITTED", label: "Not submitted" },
];

export default function AdminSellerProducts() {
  const [items, setItems] = useState<AdminSellerProductRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [approvalStatus, setApprovalStatus] = useState("PENDING");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<AdminSellerProductRow | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "10",
        approvalStatus,
      });
      if (appliedSearch) qs.set("search", appliedSearch);
      const data = await apiJson<AdminPaginated<AdminSellerProductRow>>(
        `/api/admin/seller-products?${qs.toString()}`,
      );
      setItems(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, approvalStatus, appliedSearch]);

  useEffect(() => {
    void load();
  }, [load]);

  async function approve(product: AdminSellerProductRow) {
    setApprovingId(product.id);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/admin/seller-products/${product.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "APPROVE" }),
      });
      setNotice(`"${product.name}" approved and published.`);
      await load();
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setApprovingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="Approval" className="min-w-44">
          <select
            className="input"
            value={approvalStatus}
            onChange={(event) => {
              setApprovalStatus(event.target.value);
              setPage(1);
            }}
          >
            {APPROVAL_FILTERS.map((option) => (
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
          <Field label="Search" className="min-w-48 flex-1">
            <input
              className="input"
              placeholder="Product, SKU or seller business name"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </Field>
          <button type="submit" className="btn-secondary">
            Search
          </button>
        </form>
        <p className="pb-2 text-xs text-slate-500">{total} product(s)</p>
      </div>

      {error && <Banner tone="error">{error}</Banner>}
      {notice && <Banner tone="success">{notice}</Banner>}

      {loading && items.length === 0 ? (
        <p className="text-sm text-slate-500">Loading seller products…</p>
      ) : items.length === 0 ? (
        <div className="card p-6 text-sm text-slate-500">
          {approvalStatus === "PENDING"
            ? "No seller products are waiting for approval."
            : "No seller products match these filters."}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((product) => {
            const expanded = expandedId === product.id;
            const pending = product.approvalStatus === "PENDING";
            return (
              <article key={product.id} className="card p-4">
                <div className="flex flex-wrap items-start gap-4">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                    {product.images[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.images[0].url}
                        alt={product.images[0].alt ?? product.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] text-slate-400">
                        No image
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-900">{product.name}</h3>
                      <span className={`badge ${productStatusBadge(product.status)}`}>
                        {product.status}
                      </span>
                      <span className={`badge ${approvalBadge(product.approvalStatus)}`}>
                        {approvalLabel(product.approvalStatus)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Sold by{" "}
                      <span className="font-semibold text-slate-700">
                        {product.seller?.businessName ?? "Unknown seller"}
                      </span>
                      {product.seller ? ` (${product.seller.status.toLowerCase()})` : ""} · SKU{" "}
                      {product.sku} · {product.category?.name ?? "Uncategorised"}
                      {product.brand ? ` · ${product.brand.name}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-slate-700">
                      <span className="font-semibold">
                        {formatMoney(product.currentPrice, product.currency)}
                      </span>
                      <span className="ml-2 text-xs text-slate-500">
                        {product.totalStock} in stock · {product.variants.length} variant
                        {product.variants.length === 1 ? "" : "s"} · {product.images.length} photo
                        {product.images.length === 1 ? "" : "s"}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {product.submittedAt
                        ? `Submitted ${formatDate(product.submittedAt)}`
                        : `Created ${formatDate(product.createdAt)}`}
                      {product.approvedAt ? ` · approved ${formatDate(product.approvedAt)}` : ""}
                    </p>
                    {product.rejectionReason && (
                      <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700">
                        Rejection reason: {product.rejectionReason}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {pending && (
                      <>
                        <SubmitButton
                          type="button"
                          busy={approvingId === product.id}
                          onClick={() => void approve(product)}
                        >
                          Approve
                        </SubmitButton>
                        <button
                          type="button"
                          className="btn-secondary border-red-200 text-red-700 hover:bg-red-50"
                          onClick={() => setRejecting(product)}
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {product.status === "ACTIVE" && product.approvalStatus === "APPROVED" && (
                      <a
                        href={`/products/${product.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-secondary"
                      >
                        View listing
                      </a>
                    )}
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setExpandedId(expanded ? null : product.id)}
                    >
                      {expanded ? "Hide details" : "Details"}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="mt-4 space-y-4 border-t border-slate-100 pt-4 text-sm">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Description
                      </h4>
                      <p className="mt-1 whitespace-pre-line text-slate-700">
                        {product.description}
                      </p>
                    </div>
                    {product.images.length > 0 && (
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                          Photos
                        </h4>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {product.images.map((image) => (
                            <a
                              key={image.id}
                              href={image.url}
                              target="_blank"
                              rel="noreferrer"
                              className="block h-16 w-16 overflow-hidden rounded-lg border border-slate-200"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={image.url}
                                alt={image.alt ?? product.name}
                                className="h-full w-full object-cover"
                              />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[560px] text-left text-sm">
                        <thead className="text-xs uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="py-2 pr-3">Variant</th>
                            <th className="py-2 pr-3">SKU</th>
                            <th className="py-2 pr-3">Price override</th>
                            <th className="py-2 pr-3">Stock</th>
                            <th className="py-2">Active</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {product.variants.map((variant) => (
                            <tr key={variant.id}>
                              <td className="py-2 pr-3 text-slate-800">{variant.title}</td>
                              <td className="py-2 pr-3 font-mono text-xs text-slate-500">
                                {variant.sku}
                              </td>
                              <td className="py-2 pr-3 text-slate-700">
                                {variant.priceOverride !== null
                                  ? formatMoney(variant.priceOverride, product.currency)
                                  : "—"}
                              </td>
                              <td className="py-2 pr-3 text-slate-700">{variant.stockQuantity}</td>
                              <td className="py-2 text-xs text-slate-600">
                                {variant.isActive ? "yes" : "no"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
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

      {rejecting && (
        <RejectProductModal
          product={rejecting}
          onClose={() => setRejecting(null)}
          onRejected={(message) => {
            setRejecting(null);
            setNotice(message);
            void load();
          }}
        />
      )}
    </div>
  );
}

function RejectProductModal({
  product,
  onClose,
  onRejected,
}: {
  product: AdminSellerProductRow;
  onClose: () => void;
  onRejected: (message: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/admin/seller-products/${product.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REJECT", reason: reason.trim() }),
      });
      onRejected(`"${product.name}" rejected. The seller was notified with your reason.`);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={`Reject ${product.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-slate-600">
          The seller sees this reason and can edit and resubmit the listing. Be specific about what
          needs to change.
        </p>
        <Field label="Reason for rejection">
          <textarea
            className="input min-h-24"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            required
            minLength={4}
            maxLength={500}
            placeholder="e.g. Product images are blurry and the description is incomplete"
          />
        </Field>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <SubmitButton busy={busy} variant="danger">
            Reject product
          </SubmitButton>
        </div>
      </form>
    </Modal>
  );
}
