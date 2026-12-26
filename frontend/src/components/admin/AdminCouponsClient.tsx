"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiJson } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";

export type AdminCouponRow = {
  id: string;
  code: string;
  description: string | null;
  type: "PERCENT" | "FIXED";
  value: number;
  minSubtotal: number | null;
  maxDiscount: number | null;
  maxUses: number | null;
  perUserLimit: number | null;
  usedCount: number;
  redemptionCount: number;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  createdAt: string;
};

type FormState = {
  code: string;
  description: string;
  type: "PERCENT" | "FIXED";
  value: string;
  minSubtotal: string;
  maxDiscount: string;
  maxUses: string;
  perUserLimit: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
};

const EMPTY_FORM: FormState = {
  code: "",
  description: "",
  type: "PERCENT",
  value: "10",
  minSubtotal: "",
  maxDiscount: "",
  maxUses: "",
  perUserLimit: "",
  startsAt: "",
  endsAt: "",
  isActive: true,
};

function toDateInput(iso: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

export default function AdminCouponsClient({
  initial,
}: {
  initial: AdminCouponRow[];
}) {
  const router = useRouter();
  const [now] = useState(() => Date.now());
  const [prevInitial, setPrevInitial] = useState(initial);
  const [coupons, setCoupons] = useState<AdminCouponRow[]>(initial);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setCoupons(initial);
  }

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(c: AdminCouponRow) {
    setEditingId(c.id);
    setForm({
      code: c.code,
      description: c.description ?? "",
      type: c.type,
      value: String(c.value),
      minSubtotal: c.minSubtotal !== null ? String(c.minSubtotal) : "",
      maxDiscount: c.maxDiscount !== null ? String(c.maxDiscount) : "",
      maxUses: c.maxUses !== null ? String(c.maxUses) : "",
      perUserLimit: c.perUserLimit !== null ? String(c.perUserLimit) : "",
      startsAt: toDateInput(c.startsAt),
      endsAt: toDateInput(c.endsAt),
      isActive: c.isActive,
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const code = form.code.trim().toUpperCase();
    const value = Number(form.value);
    const minSubtotal = form.minSubtotal.trim() ? Number(form.minSubtotal) : null;
    const maxDiscount = form.maxDiscount.trim() ? Number(form.maxDiscount) : null;
    const maxUses = form.maxUses.trim() ? Number(form.maxUses) : null;
    const perUserLimit = form.perUserLimit.trim() ? Number(form.perUserLimit) : null;

    if (code.length < 2 || !/^[A-Z0-9_-]+$/.test(code)) {
      setFormError("Coupon code must be at least 2 characters using letters, numbers, hyphens, or underscores.");
      return;
    }
    if (!Number.isFinite(value) || value <= 0) {
      setFormError("Discount value must be greater than 0.");
      return;
    }
    if (form.type === "PERCENT" && value > 100) {
      setFormError("Percentage discount cannot exceed 100%.");
      return;
    }
    if (minSubtotal !== null && (!Number.isFinite(minSubtotal) || minSubtotal < 0)) {
      setFormError("Minimum subtotal must be 0 or greater.");
      return;
    }
    if (maxDiscount !== null && (!Number.isFinite(maxDiscount) || maxDiscount <= 0)) {
      setFormError("Maximum discount must be greater than 0.");
      return;
    }
    if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) {
      setFormError("Max total uses must be a whole number of at least 1.");
      return;
    }
    if (perUserLimit !== null && (!Number.isInteger(perUserLimit) || perUserLimit < 1)) {
      setFormError("Per-user limit must be a whole number of at least 1.");
      return;
    }
    if (form.startsAt && form.endsAt && form.endsAt < form.startsAt) {
      setFormError("End date cannot be earlier than start date.");
      return;
    }

    setSaving(true);
    const payload = {
      code,
      description: form.description.trim() || null,
      type: form.type,
      value,
      minSubtotal,
      maxDiscount,
      maxUses,
      perUserLimit,
      startsAt: form.startsAt ? new Date(`${form.startsAt}T00:00:00Z`).toISOString() : null,
      endsAt: form.endsAt ? new Date(`${form.endsAt}T23:59:59Z`).toISOString() : null,
      isActive: form.isActive,
    };

    try {
      if (editingId) {
        await apiJson(`/api/admin/coupons/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setBanner({ kind: "ok", text: `Updated coupon "${payload.code}".` });
      } else {
        await apiJson("/api/admin/coupons", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setBanner({ kind: "ok", text: `Created coupon "${payload.code}".` });
      }
      setModalOpen(false);
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save coupon");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(c: AdminCouponRow) {
    setBusyId(c.id);
    setBanner(null);
    const next = !c.isActive;
    try {
      await apiJson(`/api/admin/coupons/${c.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: next }),
      });
      setCoupons((prev) =>
        prev.map((row) => (row.id === c.id ? { ...row, isActive: next } : row)),
      );
      setBanner({ kind: "ok", text: `Coupon "${c.code}" ${next ? "activated" : "paused"}.` });
      router.refresh();
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Update failed" });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(c: AdminCouponRow) {
    if (!window.confirm(`Delete coupon "${c.code}"?`)) return;
    setBusyId(c.id);
    setBanner(null);
    try {
      await apiJson(`/api/admin/coupons/${c.id}`, { method: "DELETE" });
      setCoupons((prev) => prev.filter((row) => row.id !== c.id));
      setBanner({ kind: "ok", text: `Deleted coupon "${c.code}".` });
      router.refresh();
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Delete failed" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Promotions</p>
          <h1 className="text-2xl font-bold text-slate-900">Coupons</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {coupons.length} promo code{coupons.length === 1 ? "" : "s"} · manage percentage and fixed cart discounts.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          + Add coupon
        </button>
      </div>

      {banner && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            banner.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="ml-4 font-bold opacity-70 hover:opacity-100">
            &times;
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-[820px] w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Discount</th>
              <th className="px-4 py-3">Usage</th>
              <th className="px-4 py-3">Valid Window</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {coupons.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                  No coupons yet. Create your first promo code to boost conversions.
                </td>
              </tr>
            )}
            {coupons.map((c) => {
              const expired = c.endsAt ? new Date(c.endsAt).getTime() < now : false;
              return (
                <tr key={c.id} className="align-middle transition hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <p className="font-mono text-sm font-bold text-slate-900">{c.code}</p>
                    {c.description && <p className="line-clamp-1 text-xs text-slate-500">{c.description}</p>}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">
                      {c.type === "PERCENT" ? `${c.value}% off` : `${formatMoney(c.value, "UGX")} off`}
                    </p>
                    {c.minSubtotal !== null && (
                      <p className="text-[11px] text-slate-500">Min {formatMoney(c.minSubtotal, "UGX")}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {c.usedCount}
                    {c.maxUses !== null ? ` / ${c.maxUses}` : " uses"}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {c.startsAt || c.endsAt ? (
                      <>
                        {c.startsAt ? formatDate(c.startsAt) : "Any"} &ndash;{" "}
                        {c.endsAt ? formatDate(c.endsAt) : "No expiry"}
                      </>
                    ) : (
                      "Always valid"
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => toggleActive(c)}
                      className={`badge transition ${
                        !c.isActive
                          ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                          : expired
                            ? "bg-slate-200 text-slate-600"
                            : "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                      }`}
                    >
                      {!c.isActive ? "Paused" : expired ? "Expired" : "Active"}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => handleDelete(c)}
                        className="text-xs font-medium text-red-600 hover:text-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? "Edit coupon" : "Create coupon"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100">
                &times;
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} noValidate className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="cp-code">Code *</label>
                  <input
                    id="cp-code"
                    required
                    minLength={2}
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    className="input font-mono uppercase"
                    placeholder="SAVE10"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="cp-type">Discount type *</label>
                  <select
                    id="cp-type"
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value as FormState["type"] })}
                    className="input"
                  >
                    <option value="PERCENT">Percentage (%)</option>
                    <option value="FIXED">Fixed amount (UGX)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="label" htmlFor="cp-desc">Description</label>
                <input
                  id="cp-desc"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="input"
                  placeholder="Holiday sale 10% off orders over 50k"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="label" htmlFor="cp-val">Value *</label>
                  <input
                    id="cp-val"
                    type="number"
                    required
                    min="0.01"
                    step="any"
                    value={form.value}
                    onChange={(e) => setForm({ ...form, value: e.target.value })}
                    className="input"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="cp-min">Min subtotal</label>
                  <input
                    id="cp-min"
                    type="number"
                    min="0"
                    step="any"
                    value={form.minSubtotal}
                    onChange={(e) => setForm({ ...form, minSubtotal: e.target.value })}
                    className="input"
                    placeholder="Optional"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="cp-cap">Max discount</label>
                  <input
                    id="cp-cap"
                    type="number"
                    min="1"
                    step="any"
                    value={form.maxDiscount}
                    onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })}
                    className="input"
                    placeholder="Optional"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="cp-max">Max total uses</label>
                  <input
                    id="cp-max"
                    type="number"
                    min="1"
                    value={form.maxUses}
                    onChange={(e) => setForm({ ...form, maxUses: e.target.value })}
                    className="input"
                    placeholder="Unlimited"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="cp-per">Per-user limit</label>
                  <input
                    id="cp-per"
                    type="number"
                    min="1"
                    value={form.perUserLimit}
                    onChange={(e) => setForm({ ...form, perUserLimit: e.target.value })}
                    className="input"
                    placeholder="Unlimited"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label" htmlFor="cp-start">Starts on</label>
                  <input
                    id="cp-start"
                    type="date"
                    value={form.startsAt}
                    onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                    className="input"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="cp-end">Ends on</label>
                  <input
                    id="cp-end"
                    type="date"
                    value={form.endsAt}
                    onChange={(e) => setForm({ ...form, endsAt: e.target.value })}
                    className="input"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-orange-600"
                />
                Active immediately
              </label>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Saving…" : editingId ? "Save changes" : "Create coupon"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
