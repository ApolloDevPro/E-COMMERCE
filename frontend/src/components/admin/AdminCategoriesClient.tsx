"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiJson } from "@/lib/api";
import { isValidHttpUrl, uploadAdminImage } from "@/lib/admin-upload";

export type AdminCategoryRow = {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  sortOrder: number;
  parent: { id: string; name: string } | null;
  _count: { products: number; children: number };
};

type FormState = {
  name: string;
  slug: string;
  imageUrl: string;
  parentId: string;
  sortOrder: string;
};

const EMPTY_FORM: FormState = {
  name: "",
  slug: "",
  imageUrl: "",
  parentId: "",
  sortOrder: "0",
};

export default function AdminCategoriesClient({
  initial,
  openNewOnLoad = false,
}: {
  initial: AdminCategoryRow[];
  openNewOnLoad?: boolean;
}) {
  const router = useRouter();
  const [prevInitial, setPrevInitial] = useState(initial);
  const [categories, setCategories] = useState<AdminCategoryRow[]>(initial);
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
    setCategories(initial);
  }

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(cat: AdminCategoryRow) {
    setEditingId(cat.id);
    setForm({
      name: cat.name,
      slug: cat.slug,
      imageUrl: cat.imageUrl ?? "",
      parentId: cat.parent?.id ?? "",
      sortOrder: String(cat.sortOrder),
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function handleImageFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setFormError(null);
    try {
      const url = await uploadAdminImage(file, "categories");
      setForm((prev) => ({ ...prev, imageUrl: url }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not upload image");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const name = form.name.trim();
    const slug = form.slug.trim();
    const imageUrl = form.imageUrl.trim();
    const sortOrder = form.sortOrder.trim() ? Number(form.sortOrder) : 0;

    if (name.length < 2) {
      setFormError("Category name must be at least 2 characters.");
      return;
    }
    if (slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      setFormError("Slug must use lowercase letters, numbers, and hyphens only.");
      return;
    }
    if (imageUrl && !isValidHttpUrl(imageUrl)) {
      setFormError("Image URL must start with http:// or https://.");
      return;
    }
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      setFormError("Sort order must be a whole number of 0 or greater.");
      return;
    }

    setSaving(true);
    const payload = {
      name,
      ...(slug ? { slug } : {}),
      imageUrl,
      parentId: form.parentId || null,
      sortOrder,
    };

    try {
      if (editingId) {
        await apiJson(`/api/admin/categories/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setBanner({ kind: "ok", text: `Updated category "${payload.name}".` });
      } else {
        await apiJson("/api/admin/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setBanner({ kind: "ok", text: `Created category "${payload.name}".` });
      }
      setModalOpen(false);
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save category");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(cat: AdminCategoryRow) {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    setBusyId(cat.id);
    setBanner(null);
    try {
      await apiJson(`/api/admin/categories/${cat.id}`, { method: "DELETE" });
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      setBanner({ kind: "ok", text: `Deleted category "${cat.name}".` });
      router.refresh();
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Could not delete category" });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Catalogue</p>
          <h1 className="text-2xl font-bold text-slate-900">Categories</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {categories.length} categories powering navigation and the homepage category shelf.
          </p>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary">
          + Add category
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
        <table className="min-w-[680px] w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Parent</th>
              <th className="px-4 py-3">Products</th>
              <th className="px-4 py-3">Subcategories</th>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {categories.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                  No categories found.
                </td>
              </tr>
            )}
            {categories.map((cat) => (
              <tr key={cat.id} className="align-middle transition hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                      {cat.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={cat.imageUrl} alt={cat.name} className="h-full w-full object-cover" />
                      )}
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900">{cat.name}</p>
                      <p className="font-mono text-[11px] text-slate-400">{cat.slug}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-slate-600">{cat.parent?.name ?? "—"}</td>
                <td className="px-4 py-3 text-slate-600">{cat._count.products}</td>
                <td className="px-4 py-3 text-slate-600">{cat._count.children}</td>
                <td className="px-4 py-3 text-slate-600">{cat.sortOrder}</td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openEdit(cat)}
                      className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busyId === cat.id}
                      onClick={() => handleDelete(cat)}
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
                {editingId ? "Edit category" : "Add category"}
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
                <label className="label" htmlFor="c-name">Name *</label>
                <input
                  id="c-name"
                  required
                  minLength={2}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="input"
                />
              </div>
              <div>
                <label className="label" htmlFor="c-slug">Slug (optional)</label>
                <input
                  id="c-slug"
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  className="input font-mono text-xs"
                  placeholder="auto-generated-from-name"
                />
              </div>
              <div>
                <label className="label" htmlFor="c-parent">Parent category</label>
                <select
                  id="c-parent"
                  value={form.parentId}
                  onChange={(e) => setForm({ ...form, parentId: e.target.value })}
                  className="input"
                >
                  <option value="">None (top-level)</option>
                  {categories
                    .filter((c) => c.id !== editingId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="c-img">Image URL or upload</label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="c-img"
                    type="url"
                    value={form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    className="input flex-1"
                    placeholder="https://..."
                  />
                  <label className="btn-secondary shrink-0 cursor-pointer text-xs">
                    {uploading ? "Uploading…" : "Upload"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleImageFile}
                      disabled={uploading}
                      className="sr-only"
                    />
                  </label>
                </div>
                {form.imageUrl && (
                  <div className="mt-2 h-14 w-14 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={form.imageUrl} alt="Preview" className="h-full w-full object-cover" />
                  </div>
                )}
              </div>
              <div>
                <label className="label" htmlFor="c-order">Sort order</label>
                <input
                  id="c-order"
                  type="number"
                  min="0"
                  value={form.sortOrder}
                  onChange={(e) => setForm({ ...form, sortOrder: e.target.value })}
                  className="input"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Saving…" : editingId ? "Save changes" : "Create category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
