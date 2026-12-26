"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiJson } from "@/lib/api";
import { isValidHttpUrl, uploadAdminImage } from "@/lib/admin-upload";

export type AdminBrandRow = {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  _count: { products: number };
};

type FormState = {
  name: string;
  slug: string;
  logoUrl: string;
};

const EMPTY_FORM: FormState = { name: "", slug: "", logoUrl: "" };

export default function AdminBrandsClient({
  initial,
  openNewOnLoad = false,
}: {
  initial: AdminBrandRow[];
  openNewOnLoad?: boolean;
}) {
  const router = useRouter();
  const [prevInitial, setPrevInitial] = useState(initial);
  const [brands, setBrands] = useState<AdminBrandRow[]>(initial);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(openNewOnLoad);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setBrands(initial);
  }

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(brand: AdminBrandRow) {
    setEditingId(brand.id);
    setForm({ name: brand.name, slug: brand.slug, logoUrl: brand.logoUrl ?? "" });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleLogoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setFormError(null);
    try {
      const url = await uploadAdminImage(file, "brands");
      setForm((prev) => ({ ...prev, logoUrl: url }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not upload logo");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const name = form.name.trim();
    const slug = form.slug.trim();
    const logoUrl = form.logoUrl.trim();

    if (name.length < 2) {
      setFormError("Brand name must be at least 2 characters.");
      return;
    }
    if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setFormError("Slug must use lowercase letters, numbers, and hyphens only.");
      return;
    }
    if (logoUrl && !isValidHttpUrl(logoUrl)) {
      setFormError("Logo URL must start with http:// or https://.");
      return;
    }

    setSaving(true);
    const payload = {
      name,
      ...(slug ? { slug } : {}),
      logoUrl,
    };

    try {
      if (editingId) {
        await apiJson(`/api/admin/brands/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setBanner({ kind: "ok", text: `Updated brand "${payload.name}".` });
      } else {
        await apiJson("/api/admin/brands", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setBanner({ kind: "ok", text: `Created brand "${payload.name}".` });
      }
      setModalOpen(false);
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save brand");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(brand: AdminBrandRow) {
    if (!window.confirm(`Delete brand "${brand.name}"?`)) return;
    setBusyId(brand.id);
    setBanner(null);
    try {
      await apiJson(`/api/admin/brands/${brand.id}`, { method: "DELETE" });
      setBrands((prev) => prev.filter((b) => b.id !== brand.id));
      setBanner({ kind: "ok", text: `Deleted brand "${brand.name}".` });
      router.refresh();
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Could not delete brand" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Catalogue</p>
          <h1 className="text-2xl font-bold text-slate-900">Brands</h1>
          <p className="mt-0.5 text-sm text-slate-500">{brands.length} brands available in store filters.</p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          + Add brand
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
        <table className="min-w-[480px] w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Brand</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Products</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {brands.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-10 text-center text-slate-500">
                  No brands found.
                </td>
              </tr>
            )}
            {brands.map((brand) => (
              <tr key={brand.id} className="align-middle transition hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-xs font-bold text-slate-500">
                      {brand.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={brand.logoUrl} alt={brand.name} className="h-full w-full object-contain p-0.5" />
                      ) : (
                        brand.name.slice(0, 1).toUpperCase()
                      )}
                    </div>
                    <span className="font-semibold text-slate-900">{brand.name}</span>
                  </div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500">{brand.slug}</td>
                <td className="px-4 py-3 text-slate-600">{brand._count.products}</td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openEdit(brand)}
                      className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busyId === brand.id}
                      onClick={() => handleDelete(brand)}
                      className="text-xs font-medium text-red-600 hover:text-red-700"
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? "Edit brand" : "Add brand"}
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
              <div>
                <label className="label" htmlFor="b-name">Name *</label>
                <input
                  id="b-name"
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="input"
                />
              </div>
              <div>
                <label className="label" htmlFor="b-slug">Slug (optional)</label>
                <input
                  id="b-slug"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  className="input font-mono text-xs"
                  placeholder="auto-generated-from-name"
                />
              </div>
              <div>
                <label className="label" htmlFor="b-logo">Logo URL or upload</label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="b-logo"
                    type="url"
                    value={form.logoUrl}
                    onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                    className="input flex-1"
                    placeholder="https://..."
                  />
                  <label className="btn-secondary shrink-0 cursor-pointer text-xs">
                    {uploading ? "Uploading…" : "Upload"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleLogoFile}
                      disabled={uploading}
                      className="sr-only"
                    />
                  </label>
                </div>
                {form.logoUrl && (
                  <div className="mt-2 h-14 w-14 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={form.logoUrl} alt="Logo preview" className="h-full w-full object-contain" />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Saving…" : editingId ? "Save changes" : "Create brand"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
