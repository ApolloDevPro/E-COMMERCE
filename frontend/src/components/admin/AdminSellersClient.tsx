"use client";

import { apiJson } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { useCallback, useEffect, useState } from "react";
import { orderBadge } from "@/components/seller/SellerDashboard";
import { approvalBadge, approvalLabel } from "@/components/seller/SellerProducts";
import { Banner, Field, FormError, Modal, errMessage } from "@/components/seller/ui";
import AdminSellerCommissions from "./AdminSellerCommissions";
import AdminSellerPayouts from "./AdminSellerPayouts";
import AdminSellerProducts from "./AdminSellerProducts";
import type {
  AdminPaginated,
  AdminSellerDetail,
  AdminSellerRow,
} from "./seller-admin-types";

type TabId = "applications" | "sellers" | "commissions" | "products" | "payouts";

const ALL_TABS: Array<{ id: TabId; label: string; permission: string }> = [
  { id: "applications", label: "Applications", permission: "sellers:manage" },
  { id: "sellers", label: "Sellers", permission: "sellers:manage" },
  { id: "commissions", label: "Commission rules", permission: "sellers:manage" },
  { id: "products", label: "Product approvals", permission: "catalogue:manage" },
  { id: "payouts", label: "Seller payouts", permission: "payouts:manage" },
];

export function sellerStatusBadge(status: string): string {
  switch (status) {
    case "APPROVED":
      return "bg-emerald-100 text-emerald-700";
    case "PENDING":
      return "bg-amber-100 text-amber-800";
    case "REJECTED":
    case "SUSPENDED":
      return "bg-red-100 text-red-700";
    default:
      return "bg-slate-200 text-slate-600";
  }
}

const SELLER_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "PENDING", label: "Pending review" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "CLOSED", label: "Closed" },
];

export default function AdminSellersClient({ permissions }: { permissions: string[] }) {
  const tabs = ALL_TABS.filter((tab) => permissions.includes(tab.permission));
  const [tab, setTab] = useState<TabId>(tabs[0]?.id ?? "products");

  if (tabs.length === 0) {
    return (
      <Banner tone="error">
        You do not have permission to manage marketplace sellers.
      </Banner>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Marketplace sellers</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review seller applications, approve products, manage commission rules and process seller
          payouts.
        </p>
      </div>

      <nav
        aria-label="Marketplace sections"
        className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1"
      >
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            aria-current={tab === item.id ? "page" : undefined}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
              tab === item.id
                ? "bg-teal-700 text-white"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === "applications" && <SellerDirectory mode="applications" />}
      {tab === "sellers" && <SellerDirectory mode="sellers" />}
      {tab === "commissions" && <AdminSellerCommissions />}
      {tab === "products" && <AdminSellerProducts />}
      {tab === "payouts" && <AdminSellerPayouts />}
    </div>
  );
}

function SellerDirectory({ mode }: { mode: "applications" | "sellers" }) {
  const isApplications = mode === "applications";
  const [items, setItems] = useState<AdminSellerRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [status, setStatus] = useState(isApplications ? "PENDING" : "");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "15" });
      if (status) qs.set("status", status);
      if (appliedSearch) qs.set("search", appliedSearch);
      const data = await apiJson<AdminPaginated<AdminSellerRow>>(
        `/api/admin/sellers?${qs.toString()}`,
      );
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

  return (
    <div className="space-y-4">
      {!isApplications && (
        <div className="card flex flex-wrap items-end gap-3 p-4">
          <Field label="Status" className="min-w-40">
            <select
              className="input"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              {SELLER_STATUS_OPTIONS.map((option) => (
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
            <Field label="Search sellers" className="min-w-48 flex-1">
              <input
                className="input"
                placeholder="Business name, owner, email, phone"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </Field>
            <button type="submit" className="btn-secondary">
              Search
            </button>
          </form>
          <p className="pb-2 text-xs text-slate-500">{total} seller(s)</p>
        </div>
      )}

      {isApplications && (
        <p className="text-xs text-slate-500">
          {total} application{total === 1 ? "" : "s"} awaiting review
        </p>
      )}

      {error && <Banner tone="error">{error}</Banner>}
      {notice && <Banner tone="success">{notice}</Banner>}

      {loading && items.length === 0 ? (
        <p className="text-sm text-slate-500">Loading sellers…</p>
      ) : items.length === 0 ? (
        <div className="card p-6 text-sm text-slate-500">
          {isApplications
            ? "No seller applications are waiting for review."
            : "No sellers match these filters."}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((seller) => (
            <article key={seller.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-slate-900">{seller.businessName}</h3>
                    <span className={`badge ${sellerStatusBadge(seller.status)}`}>
                      {seller.statusLabel}
                    </span>
                    {seller.payoutVerified && (
                      <span className="badge bg-emerald-100 text-emerald-700">
                        Payout verified
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {seller.user.fullName}
                    {seller.user.email ? ` · ${seller.user.email}` : ""}
                    {seller.user.phone ? ` · ${seller.user.phone}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {seller.businessPhone} · {seller.city}, {seller.district}
                    {seller.categoryFocus ? ` · ${seller.categoryFocus}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {seller.productCount} product(s) · {seller.orderCount} order(s) ·{" "}
                    {seller.documentCount} document(s) · applied {formatDate(seller.createdAt)}
                    {seller.commissionRate !== null
                      ? ` · commission ${seller.commissionRate}%`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setSelectedId(seller.id)}
                >
                  {isApplications ? "Review application" : "View / manage"}
                </button>
              </div>
            </article>
          ))}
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

      {selectedId && (
        <SellerDetailModal
          sellerId={selectedId}
          onClose={() => setSelectedId(null)}
          onDecided={(message) => {
            setSelectedId(null);
            setNotice(message);
            void load();
          }}
        />
      )}
    </div>
  );
}

type DecisionAction = {
  action: string;
  label: string;
  needsReason: boolean;
  tone: "primary" | "secondary" | "danger";
  hint?: string;
};

function actionsForStatus(status: string): DecisionAction[] {
  switch (status) {
    case "PENDING":
      return [
        { action: "APPROVE", label: "Approve seller", needsReason: false, tone: "primary" },
        {
          action: "REJECT",
          label: "Reject application",
          needsReason: true,
          tone: "danger",
          hint: "The applicant sees this reason and can update their details and re-apply.",
        },
      ];
    case "REJECTED":
      return [{ action: "APPROVE", label: "Approve anyway", needsReason: false, tone: "primary" }];
    case "APPROVED":
      return [
        {
          action: "SUSPEND",
          label: "Suspend seller",
          needsReason: true,
          tone: "danger",
          hint: "Suspended sellers are hidden from the storefront and cannot sell or receive payouts until reinstated.",
        },
        {
          action: "CLOSE",
          label: "Close account",
          needsReason: true,
          tone: "danger",
          hint: "Closing is permanent. The seller cannot re-apply with this account.",
        },
      ];
    case "SUSPENDED":
      return [
        { action: "REINSTATE", label: "Reinstate seller", needsReason: false, tone: "primary" },
        {
          action: "CLOSE",
          label: "Close account",
          needsReason: true,
          tone: "danger",
          hint: "Closing is permanent. The seller cannot re-apply with this account.",
        },
      ];
    default:
      return [];
  }
}

function SellerDetailModal({
  sellerId,
  onClose,
  onDecided,
}: {
  sellerId: string;
  onClose: () => void;
  onDecided: (message: string) => void;
}) {
  const [detail, setDetail] = useState<AdminSellerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<DecisionAction | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setDetail(await apiJson<AdminSellerDetail>(`/api/admin/sellers/${sellerId}`));
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, [sellerId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitAction(action: string, actionReason: string | null) {
    setBusy(true);
    setDecisionError(null);
    try {
      await apiJson(`/api/admin/sellers/${sellerId}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason: actionReason }),
      });
      onDecided(`Seller decision "${action.toLowerCase()}" applied.`);
    } catch (err) {
      setDecisionError(errMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const seller = detail?.seller;
  const actions = seller ? actionsForStatus(seller.status) : [];

  return (
    <Modal
      open
      wide
      title={seller ? seller.businessName : "Seller details"}
      onClose={onClose}
    >
      {loading && !detail && <p className="text-sm text-slate-500">Loading seller…</p>}
      {error && !detail && <Banner tone="error">{error}</Banner>}
      {detail && seller && (
        <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`badge ${sellerStatusBadge(seller.status)}`}>
              {seller.statusLabel}
            </span>
            <span className="font-mono text-xs text-slate-500">{seller.slug}</span>
            <span className="text-xs text-slate-500">
              Balance: <b className="text-slate-800">{formatMoney(detail.balance, "UGX")}</b>
            </span>
          </div>

          {actions.length > 0 && (
            <section className="rounded-xl border border-slate-200 p-4">
              <h3 className="text-sm font-bold text-slate-900">Decision</h3>
              {pending ? (
                <form
                  className="mt-3 space-y-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (pending.needsReason && reason.trim().length < 4) {
                      setDecisionError("Provide a reason (at least 4 characters).");
                      return;
                    }
                    void submitAction(pending.action, reason.trim() || null);
                  }}
                >
                  <p className="text-sm font-medium text-slate-800">{pending.label}</p>
                  {pending.hint && <p className="text-xs text-slate-500">{pending.hint}</p>}
                  <Field label={pending.needsReason ? "Reason (required)" : "Note (optional)"}>
                    <textarea
                      className="input min-h-20"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      required={pending.needsReason}
                      minLength={pending.needsReason ? 4 : undefined}
                      maxLength={500}
                    />
                  </Field>
                  <FormError message={decisionError} />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className={
                        pending.tone === "danger"
                          ? "btn-secondary border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-60"
                          : "btn-primary disabled:opacity-60"
                      }
                    >
                      {busy ? "Please wait…" : `Confirm: ${pending.label}`}
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={busy}
                      onClick={() => {
                        setPending(null);
                        setReason("");
                        setDecisionError(null);
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {actions.map((action) => (
                      <button
                        key={action.action}
                        type="button"
                        disabled={busy}
                        className={
                          action.tone === "danger"
                            ? "btn-secondary border-red-200 text-red-700 hover:bg-red-50"
                            : action.tone === "primary"
                              ? "btn-primary"
                              : "btn-secondary"
                        }
                        onClick={() => {
                          setDecisionError(null);
                          if (action.needsReason) {
                            setPending(action);
                            setReason("");
                          } else {
                            void submitAction(action.action, null);
                          }
                        }}
                      >
                        {action.label}
                      </button>
                    ))}
                  </div>
                  <FormError message={decisionError} />
                </>
              )}
            </section>
          )}

          <section>
            <h3 className="text-sm font-bold text-slate-900">Business profile</h3>
            <dl className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500">Owner</dt>
                <dd className="text-slate-800">
                  {seller.user.fullName}
                  {seller.user.status ? ` (${seller.user.status.toLowerCase()})` : ""}
                </dd>
                <dd className="text-xs text-slate-500">
                  {seller.user.email ?? "No email"} · {seller.user.phone ?? "No phone"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Contact</dt>
                <dd className="text-slate-800">
                  {seller.businessPhone}
                  {seller.businessEmail ? ` · ${seller.businessEmail}` : ""}
                </dd>
                <dd className="text-xs text-slate-500">
                  {seller.businessAddress}, {seller.city}, {seller.district}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Business type / focus</dt>
                <dd className="text-slate-800">
                  {seller.businessType || "—"} · {seller.categoryFocus || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Tax ID / Website</dt>
                <dd className="text-slate-800">
                  {seller.taxId || "—"} ·{" "}
                  {seller.website ? (
                    <a
                      href={seller.website}
                      target="_blank"
                      rel="noreferrer"
                      className="text-teal-700 underline"
                    >
                      {seller.website}
                    </a>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Agreement</dt>
                <dd className="text-slate-800">
                  {seller.agreementVersion ?? "Not accepted"}
                  {seller.agreementAcceptedAt
                    ? ` · ${formatDate(seller.agreementAcceptedAt)}`
                    : ""}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Commission rate</dt>
                <dd className="text-slate-800">
                  {seller.commissionRate !== null
                    ? `${seller.commissionRate}%`
                    : "Default marketplace rate"}
                </dd>
              </div>
              {seller.description && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">About</dt>
                  <dd className="whitespace-pre-line text-slate-700">{seller.description}</dd>
                </div>
              )}
              {seller.rejectionReason && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">Rejection reason</dt>
                  <dd className="text-red-700">{seller.rejectionReason}</dd>
                </div>
              )}
              {seller.suspensionReason && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-500">Suspension reason</dt>
                  <dd className="text-red-700">{seller.suspensionReason}</dd>
                </div>
              )}
            </dl>
          </section>

          <section>
            <h3 className="text-sm font-bold text-slate-900">Verification documents</h3>
            {seller.documents.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">No documents uploaded.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 text-sm">
                {seller.documents.map((doc) => (
                  <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="text-slate-800">
                      {doc.title}
                      <span className="ml-2 text-xs text-slate-500">
                        {doc.type.replaceAll("_", " ").toLowerCase()} · {formatDate(doc.createdAt)}
                      </span>
                      {doc.verified && (
                        <span className="badge ml-2 bg-emerald-100 text-emerald-700">Verified</span>
                      )}
                    </span>
                    <a
                      href={doc.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-teal-700 hover:underline"
                    >
                      View document
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="text-sm font-bold text-slate-900">Payout account</h3>
            {seller.payoutAccount ? (
              <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-slate-500">Provider</dt>
                  <dd className="text-slate-800">{seller.payoutAccount.providerLabel}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Account name</dt>
                  <dd className="text-slate-800">{seller.payoutAccount.accountName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Account number</dt>
                  <dd className="text-slate-800">{seller.payoutAccount.accountNumber}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Status</dt>
                  <dd>
                    <span
                      className={`badge ${
                        seller.payoutAccount.verified
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {seller.payoutAccount.verified ? "Verified" : "Unverified"}
                    </span>
                  </dd>
                </div>
                {seller.payoutAccount.branchName && (
                  <div>
                    <dt className="text-xs text-slate-500">Branch</dt>
                    <dd className="text-slate-800">{seller.payoutAccount.branchName}</dd>
                  </div>
                )}
                {seller.payoutAccount.verifiedAt && (
                  <div>
                    <dt className="text-xs text-slate-500">Verified at</dt>
                    <dd className="text-slate-800">
                      {formatDate(seller.payoutAccount.verifiedAt)}
                    </dd>
                  </div>
                )}
                {seller.payoutAccount.pendingChange && (
                  <div className="sm:col-span-3">
                    <dt className="text-xs text-slate-500">Pending change</dt>
                    <dd className="text-amber-800">
                      {seller.payoutAccount.pendingChange.provider.replaceAll("_", " ").toLowerCase()}{" "}
                      · {seller.payoutAccount.pendingChange.accountName} ·{" "}
                      {seller.payoutAccount.pendingChange.accountNumber}
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <p className="mt-1 text-xs text-slate-500">No payout account added.</p>
            )}
          </section>

          {seller.commissionRules.length > 0 && (
            <section>
              <h3 className="text-sm font-bold text-slate-900">Seller-specific commission rules</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {seller.commissionRules.map((rule) => (
                  <li key={rule.id} className="text-slate-700">
                    <b>{rule.rate}%</b> · {rule.category ? rule.category.name : "All categories"} ·{" "}
                    {rule.isActive ? "active" : "inactive"}
                    {rule.note ? ` · ${rule.note}` : ""}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="text-sm font-bold text-slate-900">Products ({detail.products.length})</h3>
            {detail.products.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">No products yet.</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="py-1.5 pr-3">Product</th>
                      <th className="py-1.5 pr-3">Price</th>
                      <th className="py-1.5 pr-3">Status</th>
                      <th className="py-1.5">Approval</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.products.map((product) => (
                      <tr key={product.id}>
                        <td className="py-1.5 pr-3">
                          <p className="font-medium text-slate-800">{product.name}</p>
                          <p className="text-xs text-slate-500">
                            {product.sku} · {product.variantCount} variant(s) · {product.reviewCount} review(s)
                          </p>
                        </td>
                        <td className="py-1.5 pr-3 text-slate-700">
                          {formatMoney(product.currentPrice, "UGX")}
                        </td>
                        <td className="py-1.5 pr-3 text-xs text-slate-600">
                          {product.status.toLowerCase()}
                        </td>
                        <td className="py-1.5">
                          <span className={`badge ${approvalBadge(product.approvalStatus)}`}>
                            {approvalLabel(product.approvalStatus)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section>
            <h3 className="text-sm font-bold text-slate-900">Recent orders</h3>
            {detail.recentOrders.length === 0 ? (
              <p className="mt-1 text-xs text-slate-500">No orders yet.</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 text-sm">
                {detail.recentOrders.map((order) => (
                  <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <div>
                      <p className="font-medium text-slate-800">
                        {order.code} · {order.order.customerName}
                      </p>
                      <p className="text-xs text-slate-500">
                        Master {order.order.orderNumber} · {formatDate(order.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`badge ${orderBadge(order.status)}`}>
                        {order.statusLabel}
                      </span>
                      <p className="mt-1 text-xs text-slate-600">
                        {formatMoney(order.grandTotal, "UGX")} · net{" "}
                        {formatMoney(order.netEarning, "UGX")}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Recent ledger entries</h3>
              {detail.ledger.length === 0 ? (
                <p className="mt-1 text-xs text-slate-500">No ledger activity.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-xs text-slate-600">
                  {detail.ledger.map((entry) => (
                    <li key={entry.id}>
                      {formatDate(entry.createdAt)} · {entry.type.replaceAll("_", " ").toLowerCase()} ·{" "}
                      <span className={entry.amount < 0 ? "text-red-600" : "text-emerald-700"}>
                        {entry.amount < 0 ? "-" : "+"}
                        {formatMoney(Math.abs(entry.amount), "UGX")}
                      </span>{" "}
                      · balance {formatMoney(entry.balanceAfter, "UGX")}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Recent payouts</h3>
              {detail.payouts.length === 0 ? (
                <p className="mt-1 text-xs text-slate-500">No payouts requested.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-xs text-slate-600">
                  {detail.payouts.map((payout) => (
                    <li key={payout.id}>
                      {payout.reference} · {formatMoney(payout.amount, payout.currency)} ·{" "}
                      {payout.status.toLowerCase()}
                      {payout.failureReason ? ` · ${payout.failureReason}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <div className="flex justify-end">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
