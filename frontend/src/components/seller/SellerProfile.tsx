"use client";

import { apiJson } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useState, type FormEvent } from "react";
import { Banner, Field, FormError, SubmitButton, errMessage, uploadImage } from "./ui";
import type { SellerDocument, SellerOwn } from "./types";

const DOC_TYPES: Array<{ value: string; label: string }> = [
  { value: "BUSINESS_REGISTRATION", label: "Business registration" },
  { value: "TAX_ID", label: "TIN / Tax ID" },
  { value: "NATIONAL_ID", label: "National ID" },
  { value: "TRADING_LICENSE", label: "Trading licence" },
  { value: "BANK_STATEMENT", label: "Bank statement" },
  { value: "OTHER", label: "Other" },
];

function docTypeLabel(type: string): string {
  return DOC_TYPES.find((option) => option.value === type)?.label ?? type;
}

export default function SellerProfile({
  seller,
  onChanged,
}: {
  seller: SellerOwn;
  onChanged: () => Promise<void> | void;
}) {
  const [form, setForm] = useState({
    businessName: seller.businessName,
    businessType: seller.businessType ?? "",
    description: seller.description ?? "",
    businessPhone: seller.businessPhone,
    businessEmail: seller.businessEmail ?? "",
    businessAddress: seller.businessAddress,
    district: seller.district,
    city: seller.city,
    categoryFocus: seller.categoryFocus ?? "",
    website: seller.website ?? "",
    taxId: seller.taxId ?? "",
    logoUrl: seller.logoUrl ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [docs, setDocs] = useState<SellerDocument[]>(seller.documents);
  const [docType, setDocType] = useState("BUSINESS_REGISTRATION");
  const [docTitle, setDocTitle] = useState("");
  const [docBusy, setDocBusy] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docNotice, setDocNotice] = useState<string | null>(null);

  function update<K extends keyof typeof form>(key: K, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await apiJson<SellerOwn>("/api/seller/profile", {
        method: "PATCH",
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
        }),
      });
      setForm((prev) => ({
        ...prev,
        logoUrl: updated.logoUrl ?? "",
        website: updated.website ?? "",
      }));
      setNotice("Business profile updated.");
      await onChanged();
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function uploadLogo(file: File) {
    setUploadingLogo(true);
    setError(null);
    try {
      update("logoUrl", await uploadImage(file, "sellers"));
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setUploadingLogo(false);
    }
  }

  async function addDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDocError(null);
    setDocNotice(null);
    const fileInput = event.currentTarget.elements.namedItem("doc-file") as HTMLInputElement | null;
    const file = fileInput?.files?.[0];
    if (!file) {
      setDocError("Choose an image to upload.");
      return;
    }
    if (docTitle.trim().length < 2) {
      setDocError("Give the document a short title.");
      return;
    }
    setDocBusy(true);
    try {
      const url = await uploadImage(file, "sellers");
      const doc = await apiJson<SellerDocument>("/api/seller/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: docType, title: docTitle.trim(), fileUrl: url }),
      });
      setDocs((prev) => [doc, ...prev]);
      setDocTitle("");
      if (fileInput) fileInput.value = "";
      setDocNotice(`${doc.title} uploaded.`);
      await onChanged();
    } catch (err) {
      setDocError(errMessage(err));
    } finally {
      setDocBusy(false);
    }
  }

  async function removeDocument(doc: SellerDocument) {
    setDocError(null);
    setDocNotice(null);
    try {
      await apiJson(`/api/seller/documents/${doc.id}`, { method: "DELETE" });
      setDocs((prev) => prev.filter((item) => item.id !== doc.id));
      setDocNotice(`${doc.title} removed.`);
      await onChanged();
    } catch (err) {
      setDocError(errMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="text-sm font-bold text-slate-900">Store standing</h2>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-slate-500">Store handle</dt>
            <dd className="font-mono text-xs text-slate-700">{seller.slug}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Status</dt>
            <dd className="font-medium text-slate-800">{seller.statusLabel}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Commission rate</dt>
            <dd className="font-medium text-slate-800">
              {seller.commissionRate !== null
                ? `${seller.commissionRate}%`
                : "Default marketplace rate"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Agreement version</dt>
            <dd className="text-slate-800">{seller.agreementVersion ?? "Not accepted"}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Agreement accepted</dt>
            <dd className="text-slate-800">
              {seller.agreementAcceptedAt ? formatDate(seller.agreementAcceptedAt) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Approved on</dt>
            <dd className="text-slate-800">{seller.approvedAt ? formatDate(seller.approvedAt) : "—"}</dd>
          </div>
        </dl>
      </section>

      <form onSubmit={saveProfile} className="card space-y-4 p-6">
        <h2 className="text-lg font-bold text-slate-900">Business profile</h2>
        {notice && <Banner tone="success">{notice}</Banner>}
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
              value={form.businessType}
              onChange={(event) => update("businessType", event.target.value)}
            />
          </Field>
          <Field label="Category focus">
            <input
              className="input"
              value={form.categoryFocus}
              onChange={(event) => update("categoryFocus", event.target.value)}
            />
          </Field>
          <Field label="About your business" className="sm:col-span-2" hint="At least 20 characters.">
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
                {uploadingLogo ? "Uploading…" : form.logoUrl ? "Replace logo" : "Upload logo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  disabled={uploadingLogo}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadLogo(file);
                    event.target.value = "";
                  }}
                />
              </label>
              {form.logoUrl && (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={form.logoUrl}
                    alt="Business logo"
                    className="h-10 w-10 rounded-lg object-cover"
                  />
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
        <FormError message={error} />
        <SubmitButton busy={busy} disabled={uploadingLogo}>
          Save profile
        </SubmitButton>
      </form>

      <section className="card p-6">
        <h2 className="text-lg font-bold text-slate-900">Verification documents</h2>
        <p className="mt-1 text-xs text-slate-500">
          Keep your business registration, TIN certificate or national ID up to date. Documents are
          reviewed by the marketplace team.
        </p>
        {docNotice && <Banner tone="success">{docNotice}</Banner>}
        <form onSubmit={addDocument} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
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
          <Field label="Title">
            <input
              className="input"
              value={docTitle}
              onChange={(event) => setDocTitle(event.target.value)}
              placeholder="e.g. Business registration certificate"
              maxLength={120}
            />
          </Field>
          <Field label="Image file">
            <input
              className="input"
              type="file"
              name="doc-file"
              accept="image/jpeg,image/png,image/webp,image/gif"
            />
          </Field>
          <SubmitButton busy={docBusy}>Upload document</SubmitButton>
        </form>
        <FormError message={docError} />
        {docs.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No documents uploaded yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100 text-sm">
            {docs.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <p className="font-medium text-slate-800">
                    {doc.title}
                    {doc.verified && (
                      <span className="badge ml-2 bg-emerald-100 text-emerald-700">Verified</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500">
                    {docTypeLabel(doc.type)} · uploaded {formatDate(doc.createdAt)} ·{" "}
                    <a
                      href={doc.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-orange-600 hover:text-orange-700"
                    >
                      View
                    </a>
                  </p>
                </div>
                <button
                  type="button"
                  className="text-xs font-semibold text-red-600 hover:text-red-700"
                  onClick={() => void removeDocument(doc)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
