"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, apiJson } from "@/lib/api";
import { isValidHttpUrl, parseCsvLine, uploadAdminImage } from "@/lib/admin-upload";
import { formatMoney } from "@/lib/format";
import type { ProductCardData, ProductListResult } from "@/lib/types";

type SimpleCategory = { id: string; name: string; parent: { id: string; name: string } | null };
type SimpleBrand = { id: string; name: string };

type VariantRow = {
  id?: string;
  sku: string;
  title: string;
  size: string;
  color: string;
  priceOverride: string;
  stockQuantity: string;
  isActive: boolean;
};

type ImageRow = {
  url: string;
  alt: string;
  isPrimary: boolean;
};

type ProductDetail = {
  id: string;
  name: string;
  sku: string;
  description: string;
  categoryId: string;
  brandId: string | null;
  price: number | string;
  discountPrice: number | string | null;
  weightGrams: number | null;
  status: "DRAFT" | "ACTIVE" | "INACTIVE" | "ARCHIVED";
  isFeatured: boolean;
  images: Array<{ id: string; url: string; alt: string | null; isPrimary: boolean }>;
  variants: Array<{
    id: string;
    sku: string;
    title: string;
    size: string | null;
    color: string | null;
    priceOverride: number | string | null;
    stockQuantity: number;
    isActive: boolean;
  }>;
};

const STATUS_OPTIONS = ["ACTIVE", "DRAFT", "INACTIVE", "ARCHIVED"] as const;

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-700",
  DRAFT: "bg-slate-100 text-slate-600",
  INACTIVE: "bg-amber-100 text-amber-800",
  ARCHIVED: "bg-red-100 text-red-700",
};

type FormState = {
  name: string;
  sku: string;
  description: string;
  categoryId: string;
  brandId: string;
  price: string;
  discountPrice: string;
  weightGrams: string;
  status: "DRAFT" | "ACTIVE" | "INACTIVE" | "ARCHIVED";
  isFeatured: boolean;
  images: ImageRow[];
  imagesDirty: boolean;
  variants: VariantRow[];
};

function emptyForm(defaultCategoryId: string): FormState {
  return {
    name: "",
    sku: "",
    description: "",
    categoryId: defaultCategoryId,
    brandId: "",
    price: "",
    discountPrice: "",
    weightGrams: "",
    status: "ACTIVE",
    isFeatured: false,
    images: [],
    imagesDirty: false,
    variants: [
      {
        sku: "",
        title: "Default",
        size: "",
        color: "",
        priceOverride: "",
        stockQuantity: "10",
        isActive: true,
      },
    ],
  };
}

export default function AdminProductsClient({
  initial,
  categories,
  brands,
  query,
  statusFilter,
  openNewOnLoad = false,
}: {
  initial: ProductListResult;
  categories: SimpleCategory[];
  brands: SimpleBrand[];
  query: string;
  statusFilter: string;
  openNewOnLoad?: boolean;
}) {
  const router = useRouter();
  const [prevInitial, setPrevInitial] = useState(initial.items);
  const [items, setItems] = useState<ProductCardData[]>(initial.items);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(openNewOnLoad);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [newImageUrl, setNewImageUrl] = useState("");
  const [form, setForm] = useState<FormState>(() => emptyForm(categories[0]?.id ?? ""));

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkStatus, setBulkStatus] = useState<string>("ACTIVE");

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [importResult, setImportResult] = useState<{
    createdCount: number;
    errorCount: number;
    errors: Array<{ row: number; name: string; message: string }>;
  } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  if (prevInitial !== initial.items) {
    setPrevInitial(initial.items);
    setItems(initial.items);
    setSelectedIds([]);
  }

  function toggleSelectAll() {
    if (selectedIds.length === items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(items.map((p) => p.id));
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function runBulk(payload: { action: "setStatus"; status: string } | { action: "setFeatured"; isFeatured: boolean }) {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setBanner(null);
    try {
      const res = await apiJson<{ updatedCount: number }>("/api/admin/products/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, ids: selectedIds }),
      });
      setBanner({
        kind: "ok",
        text: `Updated ${res.updatedCount} product${res.updatedCount === 1 ? "" : "s"}.`,
      });
      setSelectedIds([]);
      router.refresh();
    } catch (err) {
      setBanner({
        kind: "err",
        text: err instanceof Error ? err.message : "Bulk update failed",
      });
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const text = await file.text();
    setImportText(text);
    setImportError(null);
    setImportResult(null);
  }

  async function handleImportSubmit(e: React.FormEvent) {
    e.preventDefault();
    setImportError(null);
    setImportResult(null);

    const lines = importText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      setImportError("Paste or upload a CSV with a header row and at least one product row.");
      return;
    }

    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
    const idxOf = (...names: string[]) =>
      headers.findIndex((h) => names.includes(h));

    const nameIdx = idxOf("name", "title", "product");
    const skuIdx = idxOf("sku");
    const priceIdx = idxOf("price");
    const discountIdx = idxOf("discountprice", "discount_price", "discount");
    const catIdx = idxOf("categoryslug", "category_slug", "category");
    const brandIdx = idxOf("brandslug", "brand_slug", "brand");
    const descIdx = idxOf("description", "desc");
    const statusIdx = idxOf("status");
    const featuredIdx = idxOf("featured", "isfeatured", "is_featured");
    const stockIdx = idxOf("stock", "stockquantity", "stock_quantity");
    const imgIdx = idxOf("imageurl", "image_url", "image");

    if (nameIdx === -1 || priceIdx === -1 || catIdx === -1) {
      setImportError("CSV header must include at least: name, price, category (slug or name).");
      return;
    }

    const rows = lines.slice(1).map((line) => {
      const cols = parseCsvLine(line);
      const rawStatus = statusIdx >= 0 ? cols[statusIdx]?.toUpperCase() : "";
      const validStatus = ["ACTIVE", "DRAFT", "INACTIVE", "ARCHIVED"].includes(rawStatus)
        ? rawStatus
        : "DRAFT";
      const rawFeat = featuredIdx >= 0 ? cols[featuredIdx]?.toLowerCase() : "";
      return {
        name: cols[nameIdx] ?? "",
        ...(skuIdx >= 0 && cols[skuIdx] ? { sku: cols[skuIdx] } : {}),
        price: Number(cols[priceIdx]),
        ...(discountIdx >= 0 && cols[discountIdx] ? { discountPrice: Number(cols[discountIdx]) } : {}),
        categorySlug: cols[catIdx] ?? "",
        ...(brandIdx >= 0 && cols[brandIdx] ? { brandSlug: cols[brandIdx] } : {}),
        ...(descIdx >= 0 && cols[descIdx] ? { description: cols[descIdx] } : {}),
        status: validStatus,
        isFeatured: ["yes", "true", "1"].includes(rawFeat),
        stockQuantity: stockIdx >= 0 && cols[stockIdx] ? Number(cols[stockIdx]) : 0,
        ...(imgIdx >= 0 && cols[imgIdx] ? { imageUrl: cols[imgIdx] } : {}),
      };
    });

    setImportBusy(true);
    try {
      const result = await apiJson<{
        createdCount: number;
        errorCount: number;
        errors: Array<{ row: number; name: string; message: string }>;
      }>("/api/admin/products/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rows }),
      });
      setImportResult(result);
      if (result.createdCount > 0) {
        router.refresh();
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "CSV import failed");
    } finally {
      setImportBusy(false);
    }
  }

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm(categories[0]?.id ?? ""));
    setNewImageUrl("");
    setFormError(null);
    setModalOpen(true);
  }

  async function openEdit(productId: string) {
    setEditingId(productId);
    setNewImageUrl("");
    setFormError(null);
    setLoadingDetail(true);
    setModalOpen(true);
    try {
      const detail = await apiJson<ProductDetail>(`/api/admin/products/${productId}`);
      setForm({
        name: detail.name,
        sku: detail.sku,
        description: detail.description,
        categoryId: detail.categoryId,
        brandId: detail.brandId ?? "",
        price: String(Number(detail.price)),
        discountPrice: detail.discountPrice ? String(Number(detail.discountPrice)) : "",
        weightGrams: detail.weightGrams !== null ? String(detail.weightGrams) : "",
        status: detail.status,
        isFeatured: detail.isFeatured,
        images: detail.images.map((i) => ({
          url: i.url,
          alt: i.alt ?? "",
          isPrimary: i.isPrimary,
        })),
        imagesDirty: false,
        variants:
          detail.variants.length > 0
            ? detail.variants.map((v) => ({
                id: v.id,
                sku: v.sku,
                title: v.title,
                size: v.size ?? "",
                color: v.color ?? "",
                priceOverride: v.priceOverride !== null ? String(Number(v.priceOverride)) : "",
                stockQuantity: String(v.stockQuantity),
                isActive: v.isActive,
              }))
            : [
                {
                  sku: `${detail.sku}-DEFAULT`,
                  title: "Default",
                  size: "",
                  color: "",
                  priceOverride: "",
                  stockQuantity: "0",
                  isActive: true,
                },
              ],
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to load product details");
    } finally {
      setLoadingDetail(false);
    }
  }

  function addImage() {
    const url = newImageUrl.trim();
    if (!url) return;
    if (!isValidHttpUrl(url)) {
      setFormError("Image URL must start with http:// or https://.");
      return;
    }
    setFormError(null);
    setForm((prev) => ({
      ...prev,
      imagesDirty: true,
      images: [
        ...prev.images,
        { url, alt: prev.name.trim(), isPrimary: prev.images.length === 0 },
      ],
    }));
    setNewImageUrl("");
  }

  async function handleProductImageFile(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    setUploadingImage(true);
    setFormError(null);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        uploadedUrls.push(await uploadAdminImage(file, "products"));
      }
      setForm((prev) => {
        const hadAny = prev.images.length > 0;
        const added: ImageRow[] = uploadedUrls.map((url, idx) => ({
          url,
          alt: prev.name.trim(),
          isPrimary: !hadAny && idx === 0,
        }));
        return {
          ...prev,
          imagesDirty: true,
          images: [...prev.images, ...added],
        };
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not upload image");
    } finally {
      setUploadingImage(false);
    }
  }

  function setPrimaryImage(idx: number) {
    setForm((prev) => ({
      ...prev,
      imagesDirty: true,
      images: prev.images.map((img, i) => ({ ...img, isPrimary: i === idx })),
    }));
  }

  function removeImage(idx: number) {
    setForm((prev) => {
      const next = prev.images.filter((_, i) => i !== idx);
      if (next.length > 0 && !next.some((i) => i.isPrimary)) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return { ...prev, imagesDirty: true, images: next };
    });
  }

  function addVariant() {
    setForm((prev) => ({
      ...prev,
      variants: [
        ...prev.variants,
        {
          sku: "",
          title: `Option ${prev.variants.length + 1}`,
          size: "",
          color: "",
          priceOverride: "",
          stockQuantity: "0",
          isActive: true,
        },
      ],
    }));
  }

  function updateVariant(idx: number, patch: Partial<VariantRow>) {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.map((v, i) => (i === idx ? { ...v, ...patch } : v)),
    }));
  }

  function removeNewVariant(idx: number) {
    setForm((prev) => ({
      ...prev,
      variants: prev.variants.filter((_, i) => i !== idx),
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const name = form.name.trim();
    const sku = form.sku.trim();
    const description = form.description.trim();
    const price = Number(form.price);
    const discountPrice = form.discountPrice.trim() ? Number(form.discountPrice) : null;
    const weightGrams = form.weightGrams.trim() ? Math.floor(Number(form.weightGrams)) : null;

    if (name.length < 2) {
      setFormError("Product name must be at least 2 characters.");
      return;
    }
    if (sku.length < 2) {
      setFormError("SKU must be at least 2 characters.");
      return;
    }
    if (description.length < 10) {
      setFormError("Description must be at least 10 characters.");
      return;
    }
    if (!form.categoryId) {
      setFormError("Select a category.");
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      setFormError("Enter a valid price greater than 0.");
      return;
    }
    if (discountPrice !== null && (!Number.isFinite(discountPrice) || discountPrice <= 0 || discountPrice >= price)) {
      setFormError("Discount price must be greater than 0 and lower than the regular price.");
      return;
    }
    if (weightGrams !== null && (!Number.isFinite(weightGrams) || weightGrams < 0)) {
      setFormError("Weight must be 0 or greater.");
      return;
    }

    setSaving(true);
    try {

      const payload: Record<string, unknown> = {
        name: form.name.trim(),
        sku: form.sku.trim(),
        description: form.description.trim(),
        categoryId: form.categoryId,
        brandId: form.brandId || null,
        price,
        discountPrice,
        weightGrams,
        status: form.status,
        isFeatured: form.isFeatured,
        variants: form.variants.map((v, idx) => ({
          ...(v.id ? { id: v.id } : {}),
          sku: v.sku.trim() || `${form.sku.trim().toUpperCase()}-V${idx + 1}`,
          title: v.title.trim() || `Option ${idx + 1}`,
          size: v.size.trim() || null,
          color: v.color.trim() || null,
          priceOverride: v.priceOverride.trim() ? Number(v.priceOverride) : null,
          stockQuantity: Math.max(0, Math.floor(Number(v.stockQuantity) || 0)),
          isActive: v.isActive,
        })),
      };

      if (!editingId || form.imagesDirty) {
        payload.images = form.images.map((img, idx) => ({
          url: img.url,
          alt: img.alt || form.name.trim(),
          sortOrder: idx,
          isPrimary: img.isPrimary,
        }));
      }

      if (!editingId) {
        await apiJson("/api/admin/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setBanner({ kind: "ok", text: `Product "${form.name.trim()}" created.` });
      } else {
        await apiJson(`/api/admin/products/${editingId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setBanner({ kind: "ok", text: `Product "${form.name.trim()}" updated.` });
      }

      setModalOpen(false);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && Array.isArray(err.details) && err.details.length > 0) {
        const first = err.details[0] as { path?: string; message?: string };
        setFormError(`${first.path ? `${first.path}: ` : ""}${first.message ?? err.message}`);
      } else {
        setFormError(err instanceof Error ? err.message : "Could not save product");
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleFeatured(product: ProductCardData) {
    setBusyId(product.id);
    setBanner(null);
    const next = !product.isFeatured;
    try {
      await apiJson(`/api/admin/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFeatured: next }),
      });
      setItems((prev) =>
        prev.map((item) => (item.id === product.id ? { ...item, isFeatured: next } : item)),
      );
      setBanner({
        kind: "ok",
        text: next
          ? `"${product.name}" marked as Featured.`
          : `"${product.name}" removed from Featured.`,
      });
      router.refresh();
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Update failed" });
    } finally {
      setBusyId(null);
    }
  }

  async function changeStatus(product: ProductCardData, status: string) {
    setBusyId(product.id);
    setBanner(null);
    try {
      await apiJson(`/api/admin/products/${product.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setItems((prev) =>
        prev.map((item) =>
          item.id === product.id ? { ...item, status: status as ProductCardData["status"] } : item,
        ),
      );
      setBanner({ kind: "ok", text: `Updated status of "${product.name}" to ${status}.` });
      router.refresh();
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Status update failed" });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(product: ProductCardData) {
    if (!window.confirm(`Delete "${product.name}"? This cannot be undone.`)) return;
    setBusyId(product.id);
    setBanner(null);
    try {
      await apiJson(`/api/admin/products/${product.id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((item) => item.id !== product.id));
      setBanner({ kind: "ok", text: `Deleted "${product.name}".` });
      router.refresh();
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Delete failed" });
    } finally {
      setBusyId(null);
    }
  }

  function exportCsv() {
    const header = ["Name", "SKU", "Category", "Status", "Price", "DiscountPrice", "Stock", "Featured"];
    const rows = items.map((p) => [
      `"${p.name.replaceAll('"', '""')}"`,
      p.sku,
      `"${p.category.name.replaceAll('"', '""')}"`,
      p.status,
      p.price,
      p.discountPrice ?? "",
      p.totalStock,
      p.isFeatured ? "yes" : "no",
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "shopkart-products.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const makeLink = (p: number) => {
    const s = new URLSearchParams({
      page: String(p),
      ...(query ? { q: query } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
    });
    return `/admin/products?${s}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Catalogue</p>
          <h1 className="text-2xl font-bold text-slate-900">Products</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {initial.pagination.total} total products · manage variants, gallery images, pricing, and Featured status.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setImportError(null);
              setImportResult(null);
              setImportOpen(true);
            }}
            className="btn-secondary"
          >
            Import CSV
          </button>
          <button type="button" onClick={exportCsv} className="btn-secondary">
            Export CSV
          </button>
          <button type="button" onClick={openCreate} className="btn-primary">
            + Add product
          </button>
        </div>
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

      <form method="GET" action="/admin/products" className="card flex flex-wrap items-center gap-2 p-3">
        <input name="q" defaultValue={query} placeholder="Search by name or SKU…" className="input max-w-xs" />
        <select name="status" defaultValue={statusFilter} className="input w-40">
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s.charAt(0) + s.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
        <button type="submit" className="btn-primary">Filter</button>
        <Link href="/admin/products" className="btn-secondary">Clear</Link>
      </form>

      {selectedIds.length > 0 && (
        <div className="card flex flex-wrap items-center justify-between gap-3 border-orange-200 bg-orange-50/70 px-4 py-2.5 text-sm">
          <p className="font-semibold text-orange-900">
            {selectedIds.length} selected
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk status"
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value)}
              className="input w-32 py-1 text-xs"
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulk({ action: "setStatus", status: bulkStatus })}
              className="btn-primary px-3 py-1 text-xs"
            >
              Apply status
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulk({ action: "setFeatured", isFeatured: true })}
              className="btn-secondary px-3 py-1 text-xs"
            >
              Feature
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void runBulk({ action: "setFeatured", isFeatured: false })}
              className="btn-secondary px-3 py-1 text-xs"
            >
              Unfeature
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-[880px] w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  aria-label="Select all products"
                  checked={items.length > 0 && selectedIds.length === items.length}
                  onChange={toggleSelectAll}
                  className="h-4 w-4 rounded border-slate-300 text-orange-600"
                />
              </th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Stock</th>
              <th className="px-4 py-3">Featured</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                  No products found.
                </td>
              </tr>
            )}
            {items.map((product) => {
              const isBusy = busyId === product.id;
              return (
                <tr key={product.id} className="align-middle transition hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label={`Select ${product.name}`}
                      checked={selectedIds.includes(product.id)}
                      onChange={() => toggleSelect(product.id)}
                      className="h-4 w-4 rounded border-slate-300 text-orange-600"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                        {product.image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={product.image.url} alt={product.name} className="h-full w-full object-cover" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="line-clamp-1 font-semibold text-slate-900">{product.name}</p>
                        <p className="font-mono text-[11px] text-slate-400">{product.sku}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{product.category.name}</td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Status for ${product.name}`}
                      value={product.status}
                      disabled={isBusy}
                      onChange={(e) => changeStatus(product, e.target.value)}
                      className={`rounded-full border-0 px-2.5 py-1 text-xs font-semibold outline-none ${STATUS_STYLES[product.status] ?? "bg-slate-100 text-slate-600"}`}
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s} className="bg-white text-slate-900">
                          {s}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">
                      {formatMoney(product.currentPrice, product.currency)}
                    </p>
                    {product.discountPrice && product.discountPrice < product.price && (
                      <p className="text-[11px] text-slate-400 line-through">
                        {formatMoney(product.price, product.currency)}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`badge ${
                        product.totalStock <= 0
                          ? "bg-red-100 text-red-700"
                          : product.totalStock <= 5
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {product.totalStock}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => toggleFeatured(product)}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        product.isFeatured
                          ? "bg-orange-100 text-orange-700 hover:bg-orange-200"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                      }`}
                    >
                      {product.isFeatured ? "★ Featured" : "☆ Feature"}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEdit(product.id)}
                        className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                      >
                        Edit
                      </button>
                      <Link
                        href={`/products/${product.slug}`}
                        target="_blank"
                        className="text-xs font-medium text-slate-500 hover:text-slate-800"
                      >
                        View
                      </Link>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(product)}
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

      {initial.pagination.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-2">
          {initial.pagination.hasPrevious && (
            <Link href={makeLink(initial.pagination.page - 1)} className="btn-secondary px-3 py-1.5 text-sm">
              Previous
            </Link>
          )}
          <span className="text-sm text-slate-600">
            Page {initial.pagination.page} of {initial.pagination.totalPages}
          </span>
          {initial.pagination.hasNext && (
            <Link href={makeLink(initial.pagination.page + 1)} className="btn-secondary px-3 py-1.5 text-sm">
              Next
            </Link>
          )}
        </nav>
      )}

      {/* Full Create / Edit Modal with Multi-Variant & Multi-Image Editor */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? "Edit product" : "Add new product"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100"
              >
                &times;
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {formError}
              </div>
            )}

            {loadingDetail ? (
              <p className="py-8 text-center text-sm text-slate-500">Loading product…</p>
            ) : (
              <form onSubmit={handleSave} noValidate className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="p-name">Product name *</label>
                    <input id="p-name" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input" />
                  </div>
                  <div>
                    <label className="label" htmlFor="p-sku">SKU *</label>
                    <input id="p-sku" required minLength={2} value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="input font-mono uppercase" />
                  </div>
                </div>

                <div>
                  <label className="label" htmlFor="p-desc">Description *</label>
                  <textarea id="p-desc" required minLength={10} rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="input" />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="p-cat">Category *</label>
                    <select id="p-cat" required value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="input">
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.parent ? `${c.parent.name} / ${c.name}` : c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="label" htmlFor="p-brand">Brand</label>
                    <select id="p-brand" value={form.brandId} onChange={(e) => setForm({ ...form, brandId: e.target.value })} className="input">
                      <option value="">No brand</option>
                      {brands.map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-4">
                  <div>
                    <label className="label" htmlFor="p-price">Price (UGX) *</label>
                    <input id="p-price" type="number" required min="1" step="any" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="input" />
                  </div>
                  <div>
                    <label className="label" htmlFor="p-discount">Discount price</label>
                    <input id="p-discount" type="number" min="1" step="any" value={form.discountPrice} onChange={(e) => setForm({ ...form, discountPrice: e.target.value })} className="input" placeholder="Optional" />
                  </div>
                  <div>
                    <label className="label" htmlFor="p-weight">Weight (g)</label>
                    <input id="p-weight" type="number" min="0" value={form.weightGrams} onChange={(e) => setForm({ ...form, weightGrams: e.target.value })} className="input" placeholder="Optional" />
                  </div>
                  <div>
                    <label className="label" htmlFor="p-status">Status</label>
                    <select id="p-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as FormState["status"] })} className="input">
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Multi-image gallery */}
                <div className="rounded-xl border border-slate-200 p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    Images ({form.images.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <input
                      type="url"
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      placeholder="https://... image URL"
                      className="input flex-1"
                    />
                    <button type="button" onClick={addImage} className="btn-secondary shrink-0">
                      Add URL
                    </button>
                    <label className="btn-primary shrink-0 cursor-pointer">
                      {uploadingImage ? "Uploading…" : "Upload image"}
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={handleProductImageFile}
                        disabled={uploadingImage}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  {form.images.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {form.images.map((img, idx) => (
                        <div key={`${img.url}-${idx}`} className={`overflow-hidden rounded-xl border ${img.isPrimary ? "border-orange-500 ring-1 ring-orange-200" : "border-slate-200"}`}>
                          <div className="aspect-square bg-slate-100">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={img.url} alt={img.alt || "Product"} className="h-full w-full object-cover" />
                          </div>
                          <div className="flex items-center justify-between gap-1 p-1.5 text-[10px]">
                            <button
                              type="button"
                              onClick={() => setPrimaryImage(idx)}
                              className={`font-semibold ${img.isPrimary ? "text-orange-600" : "text-slate-500 hover:text-slate-900"}`}
                            >
                              {img.isPrimary ? "Primary" : "Set primary"}
                            </button>
                            <button type="button" onClick={() => removeImage(idx)} className="text-red-600 hover:underline">
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Multi-variant editor */}
                <div className="rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-600">
                      Variants &amp; Stock ({form.variants.length})
                    </p>
                    <button type="button" onClick={addVariant} className="text-xs font-semibold text-orange-600 hover:text-orange-700">
                      + Add variant
                    </button>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {form.variants.map((v, idx) => (
                      <div key={v.id ?? `new-${idx}`} className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-6">
                        <input
                          value={v.title}
                          onChange={(e) => updateVariant(idx, { title: e.target.value })}
                          placeholder="Title"
                          className="input text-xs"
                        />
                        <input
                          value={v.sku}
                          onChange={(e) => updateVariant(idx, { sku: e.target.value })}
                          placeholder="SKU (auto)"
                          className="input font-mono text-xs uppercase"
                        />
                        <input
                          value={v.size}
                          onChange={(e) => updateVariant(idx, { size: e.target.value })}
                          placeholder="Size"
                          className="input text-xs"
                        />
                        <input
                          value={v.color}
                          onChange={(e) => updateVariant(idx, { color: e.target.value })}
                          placeholder="Color"
                          className="input text-xs"
                        />
                        <input
                          type="number"
                          min="0"
                          value={v.stockQuantity}
                          onChange={(e) => updateVariant(idx, { stockQuantity: e.target.value })}
                          placeholder="Stock"
                          className="input text-xs"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600">
                            <input
                              type="checkbox"
                              checked={v.isActive}
                              onChange={(e) => updateVariant(idx, { isActive: e.target.checked })}
                              className="h-3.5 w-3.5 rounded border-slate-300"
                            />
                            Active
                          </label>
                          {!v.id && form.variants.length > 1 && (
                            <button type="button" onClick={() => removeNewVariant(idx)} className="text-[11px] font-semibold text-red-600">
                              &times;
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-orange-600"
                  />
                  Show in Featured products on the homepage
                </label>

                <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                  <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving} className="btn-primary">
                    {saving ? "Saving…" : editingId ? "Save changes" : "Create product"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Import products from CSV</h2>
                <p className="text-xs text-slate-500">
                  Required columns: <code className="font-mono">name, price, category</code>. Optional: <code className="font-mono">sku, discountPrice, brand, description, status, stock, featured, imageUrl</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100"
              >
                &times;
              </button>
            </div>

            {importError && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {importError}
              </div>
            )}
            {importResult && (
              <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
                <p>
                  Imported <strong>{importResult.createdCount}</strong> product
                  {importResult.createdCount === 1 ? "" : "s"}
                  {importResult.errorCount > 0 ? ` · ${importResult.errorCount} failed` : ""}.
                </p>
                {importResult.errors.length > 0 && (
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-xs text-red-700">
                    {importResult.errors.slice(0, 10).map((err, i) => (
                      <li key={i}>
                        Row {err.row} ({err.name}): {err.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <form onSubmit={handleImportSubmit} noValidate className="space-y-3">
              <div>
                <label className="btn-secondary inline-flex cursor-pointer text-xs">
                  Choose CSV file
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleImportFile}
                    className="sr-only"
                  />
                </label>
              </div>
              <textarea
                rows={7}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={"name,sku,price,category,stock,status\nWireless Mouse,WM-100,45000,electronics,25,ACTIVE"}
                className="input font-mono text-xs"
              />
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setImportOpen(false)} className="btn-secondary">
                  Close
                </button>
                <button type="submit" disabled={importBusy} className="btn-primary">
                  {importBusy ? "Importing…" : "Import products"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
