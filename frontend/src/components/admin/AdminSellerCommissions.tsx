"use client";

import { apiJson } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Banner, Field, FormError, Modal, SubmitButton, errMessage } from "@/components/seller/ui";
import type {
  AdminPaginated,
  AdminSellerCommissionRule,
  AdminSellerRow,
} from "./seller-admin-types";

type CategoryNode = {
  id: string;
  name: string;
  children?: CategoryNode[];
};

function flattenCategories(nodes: CategoryNode[], depth = 0): Array<{ id: string; label: string }> {
  const result: Array<{ id: string; label: string }> = [];
  for (const node of nodes) {
    result.push({ id: node.id, label: `${"— ".repeat(depth)}${node.name}` });
    if (node.children && node.children.length > 0) {
      result.push(...flattenCategories(node.children, depth + 1));
    }
  }
  return result;
}

export default function AdminSellerCommissions() {
  const [rules, setRules] = useState<AdminSellerCommissionRule[]>([]);
  const [sellers, setSellers] = useState<Array<{ id: string; businessName: string }>>([]);
  const [categories, setCategories] = useState<Array<{ id: string; label: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [modal, setModal] = useState<{ rule: AdminSellerCommissionRule | null } | null>(null);
  const [deleting, setDeleting] = useState<AdminSellerCommissionRule | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRules(await apiJson<AdminSellerCommissionRule[]>("/api/admin/seller-commissions"));
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    let active = true;
    Promise.all([
      apiJson<AdminPaginated<AdminSellerRow>>("/api/admin/sellers?pageSize=100").catch(() => null),
      apiJson<{ tree: CategoryNode[] }>("/api/categories").catch(() => ({ tree: [] })),
    ]).then(([sellerData, categoryData]) => {
      if (!active) return;
      setSellers(
        (sellerData?.items ?? []).map((seller) => ({
          id: seller.id,
          businessName: seller.businessName,
        })),
      );
      setCategories(flattenCategories(categoryData?.tree ?? []));
    });
    return () => {
      active = false;
    };
  }, []);

  async function toggleRule(rule: AdminSellerCommissionRule) {
    setTogglingId(rule.id);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/admin/seller-commissions/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !rule.isActive }),
      });
      setNotice(`Rule ${rule.isActive ? "paused" : "activated"}.`);
      await load();
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Rules are matched seller+category first, then seller, then category, then the active
          default rule, otherwise the platform default commission applies at checkout.
        </p>
        <button
          type="button"
          className="btn-primary"
          onClick={() => setModal({ rule: null })}
        >
          Add commission rule
        </button>
      </div>

      {error && <Banner tone="error">{error}</Banner>}
      {notice && <Banner tone="success">{notice}</Banner>}

      {loading && rules.length === 0 ? (
        <p className="text-sm text-slate-500">Loading commission rules…</p>
      ) : rules.length === 0 ? (
        <div className="card p-6 text-sm text-slate-500">
          No commission rules yet. Without rules, the platform default commission applies to seller
          orders.
        </div>
      ) : (
        <div className="card overflow-x-auto p-4">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="py-2 pr-3">Seller</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Rate</th>
                <th className="py-2 pr-3">Effective</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Note</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rules.map((rule) => (
                <tr key={rule.id}>
                  <td className="py-2 pr-3 text-slate-800">
                    {rule.seller ? rule.seller.businessName : "All sellers"}
                  </td>
                  <td className="py-2 pr-3 text-slate-700">
                    {rule.category ? rule.category.name : "All categories"}
                  </td>
                  <td className="py-2 pr-3 font-semibold text-slate-900">{rule.rate}%</td>
                  <td className="py-2 pr-3 text-xs text-slate-500">
                    {rule.effectiveFrom ? formatDate(rule.effectiveFrom) : "Anytime"}
                    {" – "}
                    {rule.effectiveTo ? formatDate(rule.effectiveTo) : "Open-ended"}
                  </td>
                  <td className="py-2 pr-3">
                    <span
                      className={`badge ${
                        rule.isActive
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {rule.isActive ? "Active" : "Paused"}
                    </span>
                  </td>
                  <td className="py-2 pr-3 text-xs text-slate-500">{rule.note ?? "—"}</td>
                  <td className="py-2">
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        className="btn-secondary px-2.5 py-1 text-xs"
                        onClick={() => setModal({ rule })}
                      >
                        Edit
                      </button>
                      <SubmitButton
                        type="button"
                        busy={togglingId === rule.id}
                        className="px-2.5 py-1 text-xs"
                        onClick={() => void toggleRule(rule)}
                      >
                        {rule.isActive ? "Pause" : "Activate"}
                      </SubmitButton>
                      <button
                        type="button"
                        className="btn-secondary border-red-200 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50"
                        onClick={() => setDeleting(rule)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <CommissionRuleModal
          rule={modal.rule}
          sellers={sellers}
          categories={categories}
          onClose={() => setModal(null)}
          onSaved={(message) => {
            setModal(null);
            setNotice(message);
            void load();
          }}
        />
      )}

      {deleting && (
        <DeleteRuleModal
          rule={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            setNotice("Commission rule deleted.");
            void load();
          }}
        />
      )}
    </div>
  );
}

function CommissionRuleModal({
  rule,
  sellers,
  categories,
  onClose,
  onSaved,
}: {
  rule: AdminSellerCommissionRule | null;
  sellers: Array<{ id: string; businessName: string }>;
  categories: Array<{ id: string; label: string }>;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const editing = rule !== null;
  const [sellerId, setSellerId] = useState(rule?.sellerId ?? "");
  const [categoryId, setCategoryId] = useState(rule?.categoryId ?? "");
  const [rate, setRate] = useState(rule ? String(rule.rate) : "");
  const [effectiveFrom, setEffectiveFrom] = useState(
    rule?.effectiveFrom ? rule.effectiveFrom.slice(0, 10) : "",
  );
  const [effectiveTo, setEffectiveTo] = useState(
    rule?.effectiveTo ? rule.effectiveTo.slice(0, 10) : "",
  );
  const [note, setNote] = useState(rule?.note ?? "");
  const [isActive, setIsActive] = useState(rule?.isActive ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = {
        sellerId: sellerId || null,
        categoryId: categoryId || null,
        rate: Number(rate),
        isActive,
        effectiveFrom: effectiveFrom ? `${effectiveFrom}T00:00:00.000Z` : null,
        effectiveTo: effectiveTo ? `${effectiveTo}T23:59:59.999Z` : null,
        note: note.trim() || null,
      };
      if (editing && rule) {
        await apiJson(`/api/admin/seller-commissions/${rule.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        onSaved("Commission rule updated.");
      } else {
        await apiJson("/api/admin/seller-commissions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        onSaved("Commission rule created.");
      }
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title={editing ? "Edit commission rule" : "Add commission rule"}
      onClose={onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Seller" hint="Leave as all sellers for a marketplace-wide rule.">
            <select
              className="input"
              value={sellerId}
              onChange={(event) => setSellerId(event.target.value)}
            >
              <option value="">All sellers</option>
              {sellers.map((seller) => (
                <option key={seller.id} value={seller.id}>
                  {seller.businessName}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Category" hint="Leave as all categories to apply across the catalogue.">
            <select
              className="input"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Commission rate (%)">
            <input
              className="input"
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={rate}
              onChange={(event) => setRate(event.target.value)}
              required
            />
          </Field>
          <label className="mt-6 flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
            />
            Rule is active
          </label>
          <Field label="Effective from (optional)">
            <input
              className="input"
              type="date"
              value={effectiveFrom}
              onChange={(event) => setEffectiveFrom(event.target.value)}
            />
          </Field>
          <Field label="Effective to (optional)">
            <input
              className="input"
              type="date"
              value={effectiveTo}
              onChange={(event) => setEffectiveTo(event.target.value)}
            />
          </Field>
          <Field label="Note (optional)" className="sm:col-span-2">
            <input
              className="input"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={240}
              placeholder="e.g. Promotional 5% rate for Q1"
            />
          </Field>
        </div>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <SubmitButton busy={busy}>{editing ? "Save rule" : "Create rule"}</SubmitButton>
        </div>
      </form>
    </Modal>
  );
}

function DeleteRuleModal({
  rule,
  onClose,
  onDeleted,
}: {
  rule: AdminSellerCommissionRule;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/admin/seller-commissions/${rule.id}`, { method: "DELETE" });
      onDeleted();
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title="Delete commission rule" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          Delete the {rule.rate}% rule for{" "}
          <b>{rule.seller ? rule.seller.businessName : "all sellers"}</b> /{" "}
          <b>{rule.category ? rule.category.name : "all categories"}</b>? Past orders keep the
          commission that was charged when they were placed.
        </p>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <SubmitButton type="button" variant="danger" busy={busy} onClick={() => void remove()}>
            Delete rule
          </SubmitButton>
        </div>
      </div>
    </Modal>
  );
}
