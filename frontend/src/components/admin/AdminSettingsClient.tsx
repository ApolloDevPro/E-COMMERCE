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
  country?: string;
  districts?: string[];
  supportedLanguages?: string[];
  timezone?: string;
  maintenanceMessage?: string;
  newsletterEnabled?: boolean;
  flashSaleEnabled?: boolean;
  flashSaleTitle?: string;
  flashSaleEndsAt?: string | null;
  returnShippingFee?: number;
  freeReturnShipping?: boolean;
  maxDeliveryAttempts?: number;
  paymentTimeoutMinutes?: number;
  supportWhatsApp?: string | null;
  socialFacebook?: string | null;
  socialInstagram?: string | null;
  socialTwitter?: string | null;
  metadataTitle?: string;
  metadataDescription?: string;
  efrisEnabled?: boolean;
  efrisTin?: string;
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
  const [districtsText, setDistrictsText] = useState((initial.districts ?? []).join(", "));
  const [languagesText, setLanguagesText] = useState((initial.supportedLanguages ?? ["en"]).join(", "));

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
          country: form.country ?? "Uganda",
          districts: districtsText
            .split(",")
            .map((d) => d.trim())
            .filter(Boolean),
          supportedLanguages: languagesText
            .split(",")
            .map((l) => l.trim())
            .filter(Boolean),
          timezone: form.timezone ?? "Africa/Kampala",
          maintenanceMessage: form.maintenanceMessage ?? "",
          newsletterEnabled: form.newsletterEnabled ?? true,
          flashSaleEnabled: form.flashSaleEnabled ?? false,
          flashSaleTitle: form.flashSaleTitle ?? "Flash sale",
          flashSaleEndsAt: form.flashSaleEndsAt || null,
          returnShippingFee: Number(form.returnShippingFee ?? 0),
          freeReturnShipping: form.freeReturnShipping ?? false,
          maxDeliveryAttempts: Number(form.maxDeliveryAttempts ?? 3),
          paymentTimeoutMinutes: Number(form.paymentTimeoutMinutes ?? 30),
          supportWhatsApp: form.supportWhatsApp || null,
          socialFacebook: form.socialFacebook || null,
          socialInstagram: form.socialInstagram || null,
          socialTwitter: form.socialTwitter || null,
          metadataTitle: form.metadataTitle ?? "",
          metadataDescription: form.metadataDescription ?? "",
          efrisEnabled: form.efrisEnabled ?? false,
          efrisTin: form.efrisTin ?? "",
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
          <h2 className="text-sm font-bold text-slate-900">Storefront, regional &amp; operations</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="s-country" className="mb-1 block text-xs font-semibold text-slate-600">Country</label>
              <input id="s-country" value={form.country ?? ""} onChange={(e) => set("country", e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="s-timezone" className="mb-1 block text-xs font-semibold text-slate-600">Timezone</label>
              <input id="s-timezone" value={form.timezone ?? ""} onChange={(e) => set("timezone", e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="s-districts" className="mb-1 block text-xs font-semibold text-slate-600">Districts / cities (comma separated)</label>
              <input id="s-districts" value={districtsText} onChange={(e) => setDistrictsText(e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="s-languages" className="mb-1 block text-xs font-semibold text-slate-600">Languages (comma separated codes)</label>
              <input id="s-languages" value={languagesText} onChange={(e) => setLanguagesText(e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="s-maintenance-msg" className="mb-1 block text-xs font-semibold text-slate-600">Maintenance message</label>
              <input id="s-maintenance-msg" value={form.maintenanceMessage ?? ""} onChange={(e) => set("maintenanceMessage", e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="s-whatsapp" className="mb-1 block text-xs font-semibold text-slate-600">Support WhatsApp</label>
              <input id="s-whatsapp" value={form.supportWhatsApp ?? ""} onChange={(e) => set("supportWhatsApp", e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="s-meta-title" className="mb-1 block text-xs font-semibold text-slate-600">Default SEO title</label>
              <input id="s-meta-title" value={form.metadataTitle ?? ""} onChange={(e) => set("metadataTitle", e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="s-meta-desc" className="mb-1 block text-xs font-semibold text-slate-600">Default SEO description</label>
              <input id="s-meta-desc" value={form.metadataDescription ?? ""} onChange={(e) => set("metadataDescription", e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="s-fb" className="mb-1 block text-xs font-semibold text-slate-600">Facebook URL</label>
              <input id="s-fb" value={form.socialFacebook ?? ""} onChange={(e) => set("socialFacebook", e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="s-ig" className="mb-1 block text-xs font-semibold text-slate-600">Instagram URL</label>
              <input id="s-ig" value={form.socialInstagram ?? ""} onChange={(e) => set("socialInstagram", e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="s-tw" className="mb-1 block text-xs font-semibold text-slate-600">X / Twitter URL</label>
              <input id="s-tw" value={form.socialTwitter ?? ""} onChange={(e) => set("socialTwitter", e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="s-return-fee" className="mb-1 block text-xs font-semibold text-slate-600">Return shipping fee</label>
              <input id="s-return-fee" type="number" min={0} value={form.returnShippingFee ?? 0} onChange={(e) => set("returnShippingFee", Number(e.target.value))} className="input" />
            </div>
            <div>
              <label htmlFor="s-max-attempts" className="mb-1 block text-xs font-semibold text-slate-600">Max delivery attempts before auto-return</label>
              <input id="s-max-attempts" type="number" min={1} max={10} value={form.maxDeliveryAttempts ?? 3} onChange={(e) => set("maxDeliveryAttempts", Number(e.target.value))} className="input" />
            </div>
            <div>
              <label htmlFor="s-pay-timeout" className="mb-1 block text-xs font-semibold text-slate-600">Awaiting-payment timeout (minutes)</label>
              <input id="s-pay-timeout" type="number" min={5} max={1440} value={form.paymentTimeoutMinutes ?? 30} onChange={(e) => set("paymentTimeoutMinutes", Number(e.target.value))} className="input" />
            </div>
            <div>
              <label htmlFor="s-flash-title" className="mb-1 block text-xs font-semibold text-slate-600">Flash sale title</label>
              <input id="s-flash-title" value={form.flashSaleTitle ?? ""} onChange={(e) => set("flashSaleTitle", e.target.value)} className="input" />
            </div>
            <div>
              <label htmlFor="s-flash-ends" className="mb-1 block text-xs font-semibold text-slate-600">Flash sale ends at</label>
              <input id="s-flash-ends" type="datetime-local" value={form.flashSaleEndsAt ? form.flashSaleEndsAt.slice(0, 16) : ""} onChange={(e) => set("flashSaleEndsAt", e.target.value ? new Date(e.target.value).toISOString() : null)} className="input" />
            </div>
            <div>
              <label htmlFor="s-efris-tin" className="mb-1 block text-xs font-semibold text-slate-600">EFRIS TIN</label>
              <input id="s-efris-tin" value={form.efrisTin ?? ""} onChange={(e) => set("efrisTin", e.target.value)} className="input" />
            </div>
          </div>
          <div className="flex flex-wrap gap-4 pt-1 text-sm text-slate-700">
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.newsletterEnabled ?? true} onChange={(e) => set("newsletterEnabled", e.target.checked)} />Newsletter signup enabled</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.flashSaleEnabled ?? false} onChange={(e) => set("flashSaleEnabled", e.target.checked)} />Flash sale enabled</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.freeReturnShipping ?? false} onChange={(e) => set("freeReturnShipping", e.target.checked)} />Free return shipping</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.efrisEnabled ?? false} onChange={(e) => set("efrisEnabled", e.target.checked)} />EFRIS tax invoicing enabled</label>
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
