"use client";

import { useState, type FormEvent } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { isValidHttpUrl } from "@/lib/admin-upload";
import { isValidEmail, normalizePhone } from "@/lib/auth-validation";
import type { PaymentMethodValue } from "@/lib/commerce-types";

export type StoreSettings = {
  siteName: string;
  logoUrl: string | null;
  description: string;
  contactEmail: string;
  contactPhone: string;
  contactAddress: string;
  operatingStatus: "OPEN" | "MAINTENANCE";
  currency: string;
  taxRateBps: number;
  guestCheckoutEnabled: boolean;
  returnWindowDays: number;
  codMaxAmount: number | null;
  paymentMethodsEnabled: PaymentMethodValue[];
};

const ALL_METHODS: Array<{ value: PaymentMethodValue; label: string }> = [
  { value: "MTN_MOBILE_MONEY", label: "MTN Mobile Money" },
  { value: "AIRTEL_MONEY", label: "Airtel Money" },
  { value: "CARD", label: "Card" },
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "CASH_ON_DELIVERY", label: "Cash on delivery" },
];

export default function AdminSettingsClient({ initial }: { initial: StoreSettings }) {
  const [form, setForm] = useState<StoreSettings>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function set<K extends keyof StoreSettings>(key: K, value: StoreSettings[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function toggleMethod(method: PaymentMethodValue) {
    setForm((prev) => ({
      ...prev,
      paymentMethodsEnabled: prev.paymentMethodsEnabled.includes(method)
        ? prev.paymentMethodsEnabled.filter((m) => m !== method)
        : [...prev.paymentMethodsEnabled, method],
    }));
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const siteName = form.siteName.trim();
    const logoUrl = form.logoUrl?.trim() || "";
    const contactEmail = form.contactEmail.trim();
    const contactPhone = form.contactPhone.trim();
    const currency = form.currency.trim().toUpperCase();
    const taxRateBps = Number(form.taxRateBps);
    const returnWindowDays = Number(form.returnWindowDays);
    const codMaxAmount = form.codMaxAmount === null ? null : Number(form.codMaxAmount);

    if (siteName.length < 2) {
      setError("Site name must be at least 2 characters.");
      return;
    }
    if (logoUrl && !isValidHttpUrl(logoUrl)) {
      setError("Logo URL must start with http:// or https://.");
      return;
    }
    if (contactEmail && !isValidEmail(contactEmail)) {
      setError("Enter a valid contact email address.");
      return;
    }
    if (contactPhone && (contactPhone.length < 7 || !normalizePhone(contactPhone))) {
      setError("Enter a valid contact phone number.");
      return;
    }
    if (!/^[A-Z]{3}$/.test(currency)) {
      setError("Currency must be a 3-letter ISO code (e.g. UGX).");
      return;
    }
    if (!Number.isFinite(taxRateBps) || taxRateBps < 0 || taxRateBps > 10000) {
      setError("Tax rate must be between 0 and 10,000 basis points.");
      return;
    }
    if (!Number.isInteger(returnWindowDays) || returnWindowDays < 0 || returnWindowDays > 365) {
      setError("Return window must be between 0 and 365 days.");
      return;
    }
    if (codMaxAmount !== null && (!Number.isFinite(codMaxAmount) || codMaxAmount < 0)) {
      setError("Cash on delivery limit must be 0 or greater.");
      return;
    }
    if (form.paymentMethodsEnabled.length === 0) {
      setError("Enable at least one payment method.");
      return;
    }

    setSaving(true);
    try {
      const updated = await apiJson<StoreSettings>("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          siteName,
          logoUrl: logoUrl || null,
          description: form.description.trim(),
          contactEmail,
          contactPhone,
          contactAddress: form.contactAddress.trim(),
          operatingStatus: form.operatingStatus,
          currency,
          taxRateBps,
          guestCheckoutEnabled: form.guestCheckoutEnabled,
          returnWindowDays,
          codMaxAmount,
          paymentMethodsEnabled: form.paymentMethodsEnabled,
        }),
      });
      setForm(updated);
      setMessage("Store settings saved.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Configuration</p>
        <h1 className="mt-0.5 text-2xl font-bold text-slate-900 sm:text-3xl">Store settings</h1>
        <p className="mt-1 text-sm text-slate-500">
          Control storefront details, checkout rules, payment options and operating status.
        </p>
      </div>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}

      <form onSubmit={save} noValidate className="space-y-4">
        <section className="card space-y-3 p-5">
          <h2 className="text-sm font-bold text-slate-900">Store profile</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="s-name" className="mb-1 block text-xs font-semibold text-slate-600">
                Site name
              </label>
              <input
                id="s-name"
                value={form.siteName}
                onChange={(e) => set("siteName", e.target.value)}
                required
                className="input"
              />
            </div>
            <div>
              <label htmlFor="s-logo" className="mb-1 block text-xs font-semibold text-slate-600">
                Logo URL
              </label>
              <input
                id="s-logo"
                value={form.logoUrl ?? ""}
                onChange={(e) => set("logoUrl", e.target.value || null)}
                className="input"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="s-desc" className="mb-1 block text-xs font-semibold text-slate-600">
                Description
              </label>
              <textarea
                id="s-desc"
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                rows={2}
                className="input"
              />
            </div>
            <div>
              <label htmlFor="s-email" className="mb-1 block text-xs font-semibold text-slate-600">
                Contact email
              </label>
              <input
                id="s-email"
                type="email"
                value={form.contactEmail}
                onChange={(e) => set("contactEmail", e.target.value)}
                required
                className="input"
              />
            </div>
            <div>
              <label htmlFor="s-phone" className="mb-1 block text-xs font-semibold text-slate-600">
                Contact phone
              </label>
              <input
                id="s-phone"
                value={form.contactPhone}
                onChange={(e) => set("contactPhone", e.target.value)}
                className="input"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="s-address" className="mb-1 block text-xs font-semibold text-slate-600">
                Contact address
              </label>
              <input
                id="s-address"
                value={form.contactAddress}
                onChange={(e) => set("contactAddress", e.target.value)}
                className="input"
              />
            </div>
          </div>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="text-sm font-bold text-slate-900">Operations</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="s-status" className="mb-1 block text-xs font-semibold text-slate-600">
                Operating status
              </label>
              <select
                id="s-status"
                value={form.operatingStatus}
                onChange={(e) => set("operatingStatus", e.target.value as "OPEN" | "MAINTENANCE")}
                className="input"
              >
                <option value="OPEN">Open</option>
                <option value="MAINTENANCE">Maintenance mode</option>
              </select>
            </div>
            <div>
              <label htmlFor="s-currency" className="mb-1 block text-xs font-semibold text-slate-600">
                Currency
              </label>
              <input
                id="s-currency"
                value={form.currency}
                onChange={(e) => set("currency", e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label htmlFor="s-tax" className="mb-1 block text-xs font-semibold text-slate-600">
                Tax rate (basis points)
              </label>
              <input
                id="s-tax"
                type="number"
                min={0}
                max={5000}
                value={form.taxRateBps}
                onChange={(e) => set("taxRateBps", Number(e.target.value))}
                className="input"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                1800 = 18% VAT. 0 disables tax.
              </p>
            </div>
            <div>
              <label htmlFor="s-return" className="mb-1 block text-xs font-semibold text-slate-600">
                Return window (days)
              </label>
              <input
                id="s-return"
                type="number"
                min={0}
                max={90}
                value={form.returnWindowDays}
                onChange={(e) => set("returnWindowDays", Number(e.target.value))}
                className="input"
              />
            </div>
            <div>
              <label htmlFor="s-cod" className="mb-1 block text-xs font-semibold text-slate-600">
                COD max amount
              </label>
              <input
                id="s-cod"
                type="number"
                min={0}
                value={form.codMaxAmount ?? ""}
                onChange={(e) =>
                  set("codMaxAmount", e.target.value.trim() === "" ? null : Number(e.target.value))
                }
                placeholder="Empty = no limit"
                className="input"
              />
            </div>
            <label className="flex items-center gap-2 pt-5 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.guestCheckoutEnabled}
                onChange={(e) => set("guestCheckoutEnabled", e.target.checked)}
              />
              Allow guest checkout
            </label>
          </div>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="text-sm font-bold text-slate-900">Enabled payment methods</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {ALL_METHODS.map((m) => (
              <label
                key={m.value}
                className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700"
              >
                <input
                  type="checkbox"
                  checked={form.paymentMethodsEnabled.includes(m.value)}
                  onChange={() => toggleMethod(m.value)}
                />
                {m.label}
              </label>
            ))}
          </div>
        </section>

        <button type="submit" disabled={saving} className="btn-primary text-sm">
          {saving ? "Saving..." : "Save settings"}
        </button>
      </form>
    </div>
  );
}
