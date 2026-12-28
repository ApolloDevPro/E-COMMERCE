"use client";

import { apiJson } from "@/lib/api";
import { useEffect, useState } from "react";
import {
  Banner,
  Field,
  FormError,
  SubmitButton,
  errMessage,
  handleForm,
  uploadImage,
} from "./ui";
import type { Agreement, SellerMeResponse, SellerOwn } from "./types";

const DOC_TYPES: Array<{ value: string; label: string }> = [
  { value: "BUSINESS_REGISTRATION", label: "Business registration" },
  { value: "TAX_ID", label: "TIN / Tax ID" },
  { value: "NATIONAL_ID", label: "National ID" },
  { value: "TRADING_LICENSE", label: "Trading licence" },
  { value: "BANK_STATEMENT", label: "Bank statement" },
  { value: "OTHER", label: "Other" },
];

type DraftDoc = { type: string; title: string; fileUrl: string };

function StatusSummary({ seller }: { seller: SellerOwn }) {
  return (
    <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-xs text-slate-500">Business name</dt>
        <dd className="font-medium text-slate-900">{seller.businessName}</dd>
      </div>
      <div>
        <dt className="text-xs text-slate-500">Status</dt>
        <dd>
          <span className="badge bg-slate-100 text-slate-700">{seller.statusLabel}</span>
        </dd>
      </div>
      <div>
        <dt className="text-xs text-slate-500">Contact</dt>
        <dd className="text-slate-800">
          {seller.businessPhone}
          {seller.businessEmail ? ` · ${seller.businessEmail}` : ""}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-slate-500">Location</dt>
        <dd className="text-slate-800">
          {seller.businessAddress}, {seller.city}, {seller.district}
        </dd>
      </div>
      <div className="sm:col-span-2">
        <dt className="text-xs text-slate-500">Documents on file</dt>
        <dd className="text-slate-800">{seller.documents.length} uploaded</dd>
      </div>
      {seller.rejectionReason && (
        <div className="sm:col-span-2">
          <dt className="text-xs text-slate-500">Reviewer notes</dt>
          <dd className="text-red-700">{seller.rejectionReason}</dd>
        </div>
      )}
      {seller.suspensionReason && (
        <div className="sm:col-span-2">
          <dt className="text-xs text-slate-500">Reason</dt>
          <dd className="text-red-700">{seller.suspensionReason}</dd>
        </div>
      )}
    </dl>
  );
}

export default function SellerOnboarding({
  me,
  onChanged,
}: {
  me: SellerMeResponse;
  onChanged: () => Promise<void> | void;
}) {
  const seller = me.seller;

  if (seller && seller.status === "PENDING") {
    return (
      <div className="card p-6">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold text-slate-900">Application under review</h2>
          <span className="badge bg-amber-100 text-amber-800">Pending review</span>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Our marketplace team reviews new seller applications, usually within 1–2 business days.
          You will receive a notification once a decision is made.
        </p>
        <StatusSummary seller={seller} />
      </div>
    );
  }

  if (seller && (seller.status === "SUSPENDED" || seller.status === "CLOSED")) {
    return (
      <div className="card p-6">
        <h2 className="text-lg font-bold text-slate-900">
          Seller account {seller.statusLabel.toLowerCase()}
        </h2>
        <Banner tone="error">
          {seller.status === "SUSPENDED"
            ? "Your seller account is suspended. Selling, product submissions and payouts are paused. Contact ShopKart support for assistance."
            : "This seller account has been closed. You cannot re-apply with the same account. Contact ShopKart support if you believe this is a mistake."}
        </Banner>
        {seller.suspensionReason && (
          <p className="mt-3 text-sm text-slate-700">Reason: {seller.suspensionReason}</p>
        )}
        <StatusSummary seller={seller} />
      </div>
    );
  }

  return <SellerApplicationForm me={me} onChanged={onChanged} />;
}

function SellerApplicationForm({
  me,
  onChanged,
}: {
  me: SellerMeResponse;
  onChanged: () => Promise<void> | void;
}) {
  const existing = me.seller;
  const rejecting = existing?.status === "REJECTED";
  const [agreement, setAgreement] = useState<Agreement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [docs, setDocs] = useState<DraftDoc[]>(
    existing?.documents.map((d) => ({ type: d.type, title: d.title, fileUrl: d.fileUrl })) ?? [],
  );
  const [docType, setDocType] = useState("BUSINESS_REGISTRATION");
  const [docTitle, setDocTitle] = useState("");
  const [form, setForm] = useState({
    businessName: existing?.businessName ?? "",
    businessType: existing?.businessType ?? "",
    description: existing?.description ?? "",
    businessPhone: existing?.businessPhone ?? "",
    businessEmail: existing?.businessEmail ?? "",
    businessAddress: existing?.businessAddress ?? "",
    district: existing?.district ?? "",
    city: existing?.city ?? "",
    categoryFocus: existing?.categoryFocus ?? "",
    website: existing?.website ?? "",
    taxId: existing?.taxId ?? "",
    logoUrl: existing?.logoUrl ?? "",
  });

  useEffect(() => {
    let active = true;
    apiJson<Agreement>("/api/seller/agreement")
      .then((data) => {
        if (active) setAgreement(data);
      })
      .catch((err) => {
        if (active) setLoadError(errMessage(err));
      });
    return () => {
      active = false;
    };
  }, []);

  function update<K extends keyof typeof form>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function addDocumentFile(file: File) {
    setUploading(true);
    setError(null);
    try {
      const url = await uploadImage(file, "sellers");
      setDocs((prev) => [
        ...prev,
        {
          type: docType,
          title: docTitle.trim() || file.name.replace(/\.[^.]+$/, ""),
          fileUrl: url,
        },
      ]);
      setDocTitle("");
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setUploading(false);
    }
  }

  async function addLogoFile(file: File) {
    setError(null);
    try {
      const url = await uploadImage(file, "sellers");
      update("logoUrl", url);
    } catch (err) {
      setError(errMessage(err));
    }
  }

  const submit = (event: React.FormEvent) =>
    handleForm(
      event,
      async () => {
        if (!accepted) throw new Error("You must accept the seller agreement to continue.");
        const seller = await apiJson<SellerOwn>("/api/seller/apply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            businessName: form.businessName,
            businessType: form.businessType || null,
            description: form.description,
            businessPhone: form.businessPhone,
            businessEmail: form.businessEmail || null,
            businessAddress: form.businessAddress,
            district: form.district,
            city: form.city,
            categoryFocus: form.categoryFocus || null,
            website: form.website.trim() || null,
            taxId: form.taxId || null,
            logoUrl: form.logoUrl.trim() || null,
            documents: docs,
            agreementAccepted: true,
          }),
        });
        setSuccess(
          `${seller.businessName} application submitted. We will notify you once it is reviewed.`,
        );
        await onChanged();
      },
      setBusy,
      setError,
    );

  return (
    <div className="space-y-6">
      {rejecting && existing && (
        <Banner tone="error">
          Your previous application was rejected
          {existing.rejectionReason ? `: ${existing.rejectionReason}` : "."} Update your details
          and re-apply below.
        </Banner>
      )}

      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">Seller agreement</h2>
          {agreement && (
            <span className="badge bg-slate-100 text-slate-600">Version {agreement.version}</span>
          )}
        </div>
        {loadError && <Banner tone="error">{loadError}</Banner>}
        {!agreement && !loadError && (
          <p className="mt-2 text-sm text-slate-500">Loading agreement…</p>
        )}
        {agreement && (
          <>
            <p className="mt-2 text-sm text-slate-600">{agreement.summary}</p>
            <div className="mt-4 max-h-72 space-y-4 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              {agreement.sections.map((section) => (
                <div key={section.heading}>
                  <h3 className="font-semibold text-slate-900">{section.heading}</h3>
                  <p className="mt-1 whitespace-pre-line text-slate-600">{section.body}</p>
                </div>
              ))}
            </div>
            <label className="mt-4 flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                className="mt-1"
                checked={accepted}
                onChange={(event) => setAccepted(event.target.checked)}
              />
              <span>
                I have read and agree to the ShopKart Seller Agreement (version {agreement.version}
                ) and the marketplace commission, payout and product approval policies.
              </span>
            </label>
            {existing?.status === "APPROVED" && !existing.agreementCurrent && (
              <p className="mt-2 text-xs text-amber-700">
                A newer agreement is available. Accepting it keeps your store in good standing.
              </p>
            )}
          </>
        )}
      </section>

      <form onSubmit={submit} className="card space-y-4 p-6">
        <h2 className="text-lg font-bold text-slate-900">
          {rejecting ? "Update and re-apply" : "Business details"}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Business name" className="sm:col-span-2">
            <input
              className="input"
              value={form.businessName}
              onChange={(event) => update("businessName", event.target.value)}
              required
              minLength={2}
              maxLength={120}
            />
          </Field>
          <Field label="Business type">
            <input
              className="input"
              placeholder="e.g. Sole proprietor, Limited company"
              value={form.businessType}
              onChange={(event) => update("businessType", event.target.value)}
            />
          </Field>
          <Field label="Category focus">
            <input
              className="input"
              placeholder="e.g. Phones & accessories"
              value={form.categoryFocus}
              onChange={(event) => update("categoryFocus", event.target.value)}
            />
          </Field>
          <Field label="About your business" className="sm:col-span-2" hint="At least 20 characters. Shown on your seller profile.">
            <textarea
              className="input min-h-24"
              value={form.description}
              onChange={(event) => update("description", event.target.value)}
              required
              minLength={20}
              maxLength={2000}
            />
          </Field>
          <Field label="Business phone">
            <input
              className="input"
              value={form.businessPhone}
              onChange={(event) => update("businessPhone", event.target.value)}
              required
              minLength={7}
            />
          </Field>
          <Field label="Business email">
            <input
              className="input"
              type="email"
              value={form.businessEmail}
              onChange={(event) => update("businessEmail", event.target.value)}
            />
          </Field>
          <Field label="Business address" className="sm:col-span-2">
            <input
              className="input"
              value={form.businessAddress}
              onChange={(event) => update("businessAddress", event.target.value)}
              required
            />
          </Field>
          <Field label="City / town">
            <input
              className="input"
              value={form.city}
              onChange={(event) => update("city", event.target.value)}
              required
            />
          </Field>
          <Field label="District">
            <input
              className="input"
              value={form.district}
              onChange={(event) => update("district", event.target.value)}
              required
            />
          </Field>
          <Field label="Website (optional)">
            <input
              className="input"
              type="url"
              placeholder="https://"
              value={form.website}
              onChange={(event) => update("website", event.target.value)}
            />
          </Field>
          <Field label="TIN / Tax ID (optional)">
            <input
              className="input"
              value={form.taxId}
              onChange={(event) => update("taxId", event.target.value)}
            />
          </Field>
          <div className="sm:col-span-2">
            <span className="label">Business logo (optional)</span>
            <div className="flex flex-wrap items-center gap-3">
              <label className="btn-secondary cursor-pointer">
                {form.logoUrl ? "Replace logo" : "Upload logo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void addLogoFile(file);
                    event.target.value = "";
                  }}
                />
              </label>
              {form.logoUrl && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={form.logoUrl} alt="Business logo" className="h-10 w-10 rounded-lg object-cover" />
                  <button
                    type="button"
                    className="text-xs font-semibold text-slate-500 hover:text-red-600"
                    onClick={() => update("logoUrl", "")}
                  >
                    Remove
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-bold text-slate-900">Verification documents</h3>
          <p className="mt-1 text-xs text-slate-500">
            Upload a business registration certificate, TIN certificate or national ID (images up
            to 5 MB each). This speeds up approval.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <Field label="Document type">
              <select
                className="input"
                value={docType}
                onChange={(event) => setDocType(event.target.value)}
              >
                {DOC_TYPES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Document title">
              <input
                className="input"
                placeholder="e.g. Business registration certificate"
                value={docTitle}
                onChange={(event) => setDocTitle(event.target.value)}
              />
            </Field>
            <label className="btn-secondary cursor-pointer text-center">
              {uploading ? "Uploading…" : "Upload file"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void addDocumentFile(file);
                  event.target.value = "";
                }}
              />
            </label>
          </div>
          {docs.length > 0 ? (
            <ul className="mt-3 space-y-2">
              {docs.map((doc, index) => (
                <li
                  key={`${doc.fileUrl}-${index}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <span>
                    <span className="badge mr-2 bg-slate-100 text-slate-600">
                      {DOC_TYPES.find((d) => d.value === doc.type)?.label ?? doc.type}
                    </span>
                    {doc.title}
                  </span>
                  <button
                    type="button"
                    className="text-xs font-semibold text-red-600 hover:text-red-700"
                    onClick={() => setDocs((prev) => prev.filter((_, i) => i !== index))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-slate-500">No documents uploaded yet.</p>
          )}
        </div>

        <FormError message={error} />
        {success && <Banner tone="success">{success}</Banner>}
        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton busy={busy} disabled={!agreement || !accepted || uploading}>
            {rejecting ? "Re-submit application" : "Submit application"}
          </SubmitButton>
          {!accepted && (
            <span className="text-xs text-slate-500">Accept the seller agreement first.</span>
          )}
        </div>
      </form>
    </div>
  );
}
