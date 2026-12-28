"use client";

import { apiJson } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Banner,
  Field,
  FormError,
  Modal,
  SubmitButton,
  errMessage,
  uploadImage,
} from "./ui";
import type {
  Paginated,
  SellerBrand,
  SellerCategory,
  SellerProduct,
  SellerVariant,
} from "./types";

const APPROVAL_OPTIONS = [
  { value: "", label: "All approval states" },
  { value: "NOT_SUBMITTED", label: "Not submitted" },
  { value: "PENDING", label: "Pending review" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "ARCHIVED", label: "Archived" },
];

export function approvalLabel(status: string): string {
  switch (status) {
    case "APPROVED":
      return "Approved";
    case "PENDING":
      return "Pending review";
    case "REJECTED":
      return "Rejected";
    default:
      return "Not submitted";
  }
}

export function approvalBadge(status: string): string {
  switch (status) {
    case "APPROVED":
      return "bg-emerald-100 text-emerald-700";
    case "PENDING":
      return "bg-amber-100 text-amber-800";
    case "REJECTED":
      return "bg-red-100 text-red-700";
    default:
      return "bg-slate-100 text-slate-600";
  }
}

export function productStatusBadge(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "bg-emerald-100 text-emerald-700";
    case "INACTIVE":
      return "bg-amber-100 text-amber-800";
    case "ARCHIVED":
      return "bg-slate-200 text-slate-500";
    default:
      return "bg-slate-100 text-slate-700";
  }
}

function flattenCategories(
  nodes: SellerCategory[],
  depth = 0,
): Array<{ id: string; label: string }> {
  const result: Array<{ id: string; label: string }> = [];
  for (const node of nodes) {
    result.push({ id: node.id, label: `${"— ".repeat(depth)}${node.name}` });
    if (node.children && node.children.length > 0) {
      result.push(...flattenCategories(node.children, depth + 1));
    }
  }
  return result;
}

export default function SellerProducts({ mode }: { mode: "products" | "inventory" }) {
  const [categories, setCategories] = useState<Array<{ id: string; label: string }>>([]);
  const [brands, setBrands] = useState<SellerBrand[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiJson<{ tree: SellerCategory[] }>("/api/categories").catch(() => ({ tree: [] })),
      apiJson<SellerBrand[]>("/api/brands").catch(() => []),
    ]).then(([cats, brandList]) => {
      if (!active) return;
      setCategories(flattenCategories(cats?.tree ?? []));
      setBrands(Array.isArray(brandList) ? brandList : []);
    });
    return () => {
      active = false;
    };
  }, []);

  if (mode === "inventory") {
    return <SellerInventory />;
  }

  return <SellerProductList categories={categories} brands={brands} />;
}

function SellerProductList({
  categories,
  brands,
}: {
  categories: Array<{ id: string; label: string }>;
  brands: SellerBrand[];
}) {
  const [items, setItems] = useState<SellerProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [approvalStatus, setApprovalStatus] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SellerProduct | null>(null);
  const [deleting, setDeleting] = useState<SellerProduct | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "10" });
      if (approvalStatus) qs.set("approvalStatus", approvalStatus);
      if (status) qs.set("status", status);
      if (appliedSearch) qs.set("search", appliedSearch);
      const data = await apiJson<Paginated<SellerProduct>>(
        `/api/seller/products?${qs.toString()}`,
      );
      setItems(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, approvalStatus, status, appliedSearch]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitForReview(product: SellerProduct) {
    setSubmittingId(product.id);
    setError(null);
    setNotice(null);
    try {
      await apiJson(`/api/seller/products/${product.id}/submit`, { method: "POST" });
      setNotice(`${product.name} submitted for review.`);
      await load();
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          {total} product{total === 1 ? "" : "s"} in your store
        </p>
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          Add product
        </button>
      </div>

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="Approval" className="min-w-40">
          <select
            className="input"
            value={approvalStatus}
            onChange={(event) => {
              setApprovalStatus(event.target.value);
              setPage(1);
            }}
          >
            {APPROVAL_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Status" className="min-w-36">
          <select
            className="input"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            {STATUS_OPTIONS.map((option) => (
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
          <Field label="Search" className="min-w-44 flex-1">
            <input
              className="input"
              placeholder="Product name or SKU"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </Field>
          <button type="submit" className="btn-secondary">
            Search
          </button>
        </form>
      </div>

      {error && <Banner tone="error">{error}</Banner>}
      {notice && <Banner tone="success">{notice}</Banner>}

      {loading && items.length === 0 ? (
        <p className="text-sm text-slate-500">Loading products…</p>
      ) : items.length === 0 ? (
        <div className="card p-6 text-sm text-slate-500">
          No products yet. Create your first product, then submit it for approval to publish it on
          ShopKart.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((product) => {
            const canSubmit =
              product.approvalStatus === "NOT_SUBMITTED" || product.approvalStatus === "REJECTED";
            const editable = product.status !== "ARCHIVED";
            return (
              <article key={product.id} className="card p-4">
                <div className="flex flex-wrap items-start gap-4">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                    {product.images[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.images[0].url}
                        alt={product.images[0].alt ?? product.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[10px] text-slate-400">
                        No image
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-900">{product.name}</h3>
                      <span className={`badge ${productStatusBadge(product.status)}`}>
                        {product.status}
                      </span>
                      <span className={`badge ${approvalBadge(product.approvalStatus)}`}>
                        {approvalLabel(product.approvalStatus)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      SKU {product.sku} · {product.category?.name ?? "Uncategorised"}
                      {product.brand ? ` · ${product.brand.name}` : ""} · updated{" "}
                      {formatDate(product.updatedAt)}
                    </p>
                    <p className="mt-1 text-sm text-slate-700">
                      <span className="font-semibold">
                        {formatMoney(product.currentPrice, product.currency)}
                      </span>
                      {product.discountPrice !== null && (
                        <span className="ml-2 text-xs text-slate-400 line-through">
                          {formatMoney(product.price, product.currency)}
                        </span>
                      )}
                      <span className="ml-3 text-xs text-slate-500">
                        {product.totalStock} in stock across {product.variants.length} variant
                        {product.variants.length === 1 ? "" : "s"}
                      </span>
                    </p>
                    {product.approvalStatus === "REJECTED" && product.rejectionReason && (
                      <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700">
                        Reviewer feedback: {product.rejectionReason}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {editable && (
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          setEditing(product);
                          setFormOpen(true);
                        }}
                      >
                        Edit
                      </button>
                    )}
                    {canSubmit && (
                      <SubmitButton
                        type="button"
                        busy={submittingId === product.id}
                        onClick={() => void submitForReview(product)}
                      >
                        Submit for review
                      </SubmitButton>
                    )}
                    <button
                      type="button"
                      className="btn-secondary border-red-200 text-red-700 hover:bg-red-50"
                      onClick={() => setDeleting(product)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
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

      {formOpen && (
        <ProductFormModal
          product={editing}
          categories={categories}
          brands={brands}
          onClose={() => {
            setFormOpen(false);
            setEditing(null);
          }}
          onSaved={(message) => {
            setFormOpen(false);
            setEditing(null);
            setNotice(message);
            void load();
          }}
        />
      )}

      {deleting && (
        <DeleteProductModal
          product={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={(message) => {
            setDeleting(null);
            setNotice(message);
            void load();
          }}
        />
      )}
    </div>
  );
}

function DeleteProductModal({
  product,
  onClose,
  onDeleted,
}: {
  product: SellerProduct;
  onClose: () => void;
  onDeleted: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      const result = await apiJson<{ message: string }>(`/api/seller/products/${product.id}`, {
        method: "DELETE",
      });
      onDeleted(result.message || `${product.name} deleted.`);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open title={`Delete ${product.name}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          Products with order history are archived instead of deleted so past orders keep their
          records. This action cannot be undone.
        </p>
        <FormError message={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Keep product
          </button>
          <SubmitButton busy={busy} type="button" variant="danger" onClick={() => void remove()}>
            Delete product
          </SubmitButton>
        </div>
      </div>
    </Modal>
  );
}

type VariantDraft = {
  id?: string;
  title: string;
  sku: string;
  size: string;
  color: string;
  model: string;
  material: string;
  storageCapacity: string;
  priceOverride: string;
  stockQuantity: string;
  lowStockThreshold: string;
  isActive: boolean;
};

type ImageDraft = { url: string; alt: string; isPrimary: boolean };

function blankVariant(): VariantDraft {
  return {
    title: "Default",
    sku: "",
    size: "",
    color: "",
    model: "",
    material: "",
    storageCapacity: "",
    priceOverride: "",
    stockQuantity: "0",
    lowStockThreshold: "5",
    isActive: true,
  };
}

function ProductFormModal({
  product,
  categories,
  brands,
  onClose,
  onSaved,
}: {
  product: SellerProduct | null;
  categories: Array<{ id: string; label: string }>;
  brands: SellerBrand[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const editing = product !== null;
  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? "");
  const [brandId, setBrandId] = useState(product?.brandId ?? "");
  const [price, setPrice] = useState(product ? String(product.price) : "");
  const [discountPrice, setDiscountPrice] = useState(
    product?.discountPrice !== null && product?.discountPrice !== undefined
      ? String(product.discountPrice)
      : "",
  );
  const [weightGrams, setWeightGrams] = useState(
    product?.weightGrams !== null && product?.weightGrams !== undefined
      ? String(product.weightGrams)
      : "",
  );
  const [images, setImages] = useState<ImageDraft[]>(
    product?.images.map((img, index) => ({
      url: img.url,
      alt: img.alt ?? "",
      isPrimary: img.isPrimary || index === 0,
    })) ?? [],
  );
  const [variants, setVariants] = useState<VariantDraft[]>(
    product && product.variants.length > 0
      ? product.variants.map((v: SellerVariant) => ({
          id: v.id,
          title: v.title,
          sku: v.sku,
          size: v.size ?? "",
          color: v.color ?? "",
          model: v.model ?? "",
          material: v.material ?? "",
          storageCapacity: v.storageCapacity ?? "",
          priceOverride: v.priceOverride !== null ? String(v.priceOverride) : "",
          stockQuantity: String(v.stockQuantity),
          lowStockThreshold: String(v.lowStockThreshold),
          isActive: v.isActive,
        }))
      : [blankVariant()],
  );
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateVariant(index: number, patch: Partial<VariantDraft>) {
    setVariants((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  async function addImageFile(file: File) {
    setUploading(true);
    setError(null);
    try {
      const url = await uploadImage(file, "products");
      setImages((prev) => [
        ...prev,
        { url, alt: "", isPrimary: prev.length === 0 },
      ]);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setUploading(false);
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (!categoryId) throw new Error("Choose a category for the product.");
      const payloadVariants = variants.map((variant, index) => {
        const base: Record<string, unknown> = {
          title: variant.title.trim() || "Default",
          size: variant.size.trim() || null,
          color: variant.color.trim() || null,
          model: variant.model.trim() || null,
          material: variant.material.trim() || null,
          storageCapacity: variant.storageCapacity.trim() || null,
          priceOverride: variant.priceOverride.trim() ? Number(variant.priceOverride) : null,
          stockQuantity: Math.max(0, Math.floor(Number(variant.stockQuantity) || 0)),
          isActive: variant.isActive,
        };
        if (variant.sku.trim()) base.sku = variant.sku.trim();
        if (variant.id) base.id = variant.id;
        if (variant.lowStockThreshold.trim() !== "") {
          base.lowStockThreshold = Math.max(0, Math.floor(Number(variant.lowStockThreshold) || 0));
        }
        if (!variant.id && !variant.sku.trim()) {
          base.sku = `${(sku.trim() || "SLR").toUpperCase()}-V${index + 1}`;
        }
        return base;
      });
      const payload = {
        name: name.trim(),
        ...(sku.trim() ? { sku: sku.trim() } : {}),
        description: description.trim(),
        categoryId,
        brandId: brandId || null,
        price: Number(price),
        discountPrice: discountPrice.trim() ? Number(discountPrice) : null,
        weightGrams: weightGrams.trim() ? Math.max(0, Math.floor(Number(weightGrams))) : null,
        images: images.map((img, index) => ({
          url: img.url,
          alt: img.alt.trim() || null,
          sortOrder: index,
          isPrimary: img.isPrimary || index === 0,
        })),
        variants: payloadVariants,
      };
      if (editing && product) {
        await apiJson<SellerProduct>(`/api/seller/products/${product.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        onSaved(
          product.approvalStatus === "APPROVED"
            ? `${name.trim()} updated and sent back for approval review.`
            : `${name.trim()} updated.`,
        );
      } else {
        await apiJson<SellerProduct>("/api/seller/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        onSaved(`${name.trim()} saved as a draft. Submit it for review to publish.`);
      }
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open wide title={editing ? `Edit ${product?.name}` : "Add product"} onClose={onClose}>
      <form onSubmit={submit} className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
        {editing && product?.approvalStatus === "APPROVED" && (
          <Banner tone="warning">
            This product is live. Saving changes sends it back for approval review and hides it
            from shoppers until approved again.
          </Banner>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Product name" className="sm:col-span-2">
            <input
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              minLength={2}
              maxLength={160}
            />
          </Field>
          <Field label="SKU" hint={editing ? "Changing the SKU must keep it unique." : "Leave blank to auto-generate."}>
            <input
              className="input"
              value={sku}
              onChange={(event) => setSku(event.target.value)}
              maxLength={60}
            />
          </Field>
          <Field label="Category">
            <select
              className="input"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
              required
            >
              <option value="">Choose a category</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Brand (optional)">
            <select
              className="input"
              value={brandId}
              onChange={(event) => setBrandId(event.target.value)}
            >
              <option value="">No brand</option>
              {brands.map((brand) => (
                <option key={brand.id} value={brand.id}>
                  {brand.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Weight in grams (optional)">
            <input
              className="input"
              type="number"
              min={0}
              value={weightGrams}
              onChange={(event) => setWeightGrams(event.target.value)}
            />
          </Field>
          <Field label="Price (UGX)">
            <input
              className="input"
              type="number"
              min={1}
              step="0.01"
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              required
            />
          </Field>
          <Field label="Discount price (optional)" hint="Must be lower than the normal price.">
            <input
              className="input"
              type="number"
              min={0}
              step="0.01"
              value={discountPrice}
              onChange={(event) => setDiscountPrice(event.target.value)}
            />
          </Field>
          <Field label="Description" className="sm:col-span-2" hint="At least 20 characters.">
            <textarea
              className="input min-h-28"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              required
              minLength={20}
              maxLength={5000}
            />
          </Field>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Photos</h3>
              <p className="text-xs text-slate-500">
                Up to 8 images. The first marked primary is used on product cards.
              </p>
            </div>
            <label className="btn-secondary cursor-pointer">
              {uploading ? "Uploading…" : "Upload photo"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                disabled={uploading || images.length >= 8}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void addImageFile(file);
                  event.target.value = "";
                }}
              />
            </label>
          </div>
          {images.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500">No photos uploaded yet.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {images.map((image, index) => (
                <li
                  key={`${image.url}-${index}`}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 p-2"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={image.url} alt="" className="h-12 w-12 rounded-lg object-cover" />
                  <input
                    className="input min-w-40 flex-1"
                    placeholder="Alt text (optional)"
                    value={image.alt}
                    onChange={(event) =>
                      setImages((prev) =>
                        prev.map((item, i) =>
                          i === index ? { ...item, alt: event.target.value } : item,
                        ),
                      )
                    }
                  />
                  <label className="flex items-center gap-1 text-xs text-slate-600">
                    <input
                      type="radio"
                      name="primary-image"
                      checked={image.isPrimary || index === 0}
                      onChange={() =>
                        setImages((prev) =>
                          prev.map((item, i) => ({ ...item, isPrimary: i === index })),
                        )
                      }
                    />
                    Primary
                  </label>
                  <button
                    type="button"
                    className="text-xs font-semibold text-red-600 hover:text-red-700"
                    onClick={() =>
                      setImages((prev) => {
                        const next = prev.filter((_, i) => i !== index);
                        if (next.length > 0 && !next.some((item) => item.isPrimary)) {
                          next[0] = { ...next[0], isPrimary: true };
                        }
                        return next;
                      })
                    }
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Variants &amp; stock</h3>
              <p className="text-xs text-slate-500">
                Add a row per size, colour or model. Each row keeps its own SKU and stock level.
              </p>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setVariants((prev) => [...prev, { ...blankVariant(), title: "", stockQuantity: "0", lowStockThreshold: "5" }])}
            >
              Add variant
            </button>
          </div>
          <div className="mt-3 space-y-3">
            {variants.map((variant, index) => (
              <div key={variant.id ?? `new-${index}`} className="rounded-xl border border-slate-200 p-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Variant title">
                    <input
                      className="input"
                      placeholder="e.g. Black / 128GB"
                      value={variant.title}
                      onChange={(event) => updateVariant(index, { title: event.target.value })}
                      required
                    />
                  </Field>
                  <Field label="Variant SKU" hint={variant.id ? "Must stay unique." : "Optional; auto-generated if blank."}>
                    <input
                      className="input"
                      value={variant.sku}
                      onChange={(event) => updateVariant(index, { sku: event.target.value })}
                    />
                  </Field>
                  <Field label="Price override (optional)">
                    <input
                      className="input"
                      type="number"
                      min={1}
                      step="0.01"
                      value={variant.priceOverride}
                      onChange={(event) => updateVariant(index, { priceOverride: event.target.value })}
                    />
                  </Field>
                  <Field label="Color">
                    <input
                      className="input"
                      value={variant.color}
                      onChange={(event) => updateVariant(index, { color: event.target.value })}
                    />
                  </Field>
                  <Field label="Size">
                    <input
                      className="input"
                      value={variant.size}
                      onChange={(event) => updateVariant(index, { size: event.target.value })}
                    />
                  </Field>
                  <Field label="Model">
                    <input
                      className="input"
                      value={variant.model}
                      onChange={(event) => updateVariant(index, { model: event.target.value })}
                    />
                  </Field>
                  <Field label="Material">
                    <input
                      className="input"
                      value={variant.material}
                      onChange={(event) => updateVariant(index, { material: event.target.value })}
                    />
                  </Field>
                  <Field label="Storage capacity">
                    <input
                      className="input"
                      value={variant.storageCapacity}
                      onChange={(event) =>
                        updateVariant(index, { storageCapacity: event.target.value })
                      }
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Stock">
                      <input
                        className="input"
                        type="number"
                        min={0}
                        value={variant.stockQuantity}
                        onChange={(event) =>
                          updateVariant(index, { stockQuantity: event.target.value })
                        }
                      />
                    </Field>
                    <Field label="Low-stock alert">
                      <input
                        className="input"
                        type="number"
                        min={0}
                        value={variant.lowStockThreshold}
                        onChange={(event) =>
                          updateVariant(index, { lowStockThreshold: event.target.value })
                        }
                      />
                    </Field>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={variant.isActive}
                      onChange={(event) => updateVariant(index, { isActive: event.target.checked })}
                    />
                    Available for sale
                  </label>
                  {variant.id ? (
                    <span className="text-[11px] text-slate-400">
                      Existing variants can be deactivated but not deleted.
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="text-xs font-semibold text-red-600 hover:text-red-700"
                      disabled={variants.length <= 1}
                      onClick={() => setVariants((prev) => prev.filter((_, i) => i !== index))}
                    >
                      Remove variant
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <FormError message={error} />
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-slate-100 bg-white pt-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <SubmitButton busy={busy} disabled={uploading}>
            {editing ? "Save changes" : "Save draft product"}
          </SubmitButton>
        </div>
      </form>
    </Modal>
  );
}

function SellerInventory() {
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<
    Record<string, { stockQuantity: string; lowStockThreshold: string; isActive: boolean }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiJson<Paginated<SellerProduct>>(
        "/api/seller/products?pageSize=100",
      );
      const active = data.items.filter((product) => product.status !== "ARCHIVED");
      setProducts(active);
      const next: typeof drafts = {};
      for (const product of active) {
        for (const variant of product.variants) {
          next[variant.id] = {
            stockQuantity: String(variant.stockQuantity),
            lowStockThreshold: String(variant.lowStockThreshold),
            isActive: variant.isActive,
          };
        }
      }
      setDrafts(next);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(productId: string, variantId: string) {
    const draft = drafts[variantId];
    if (!draft) return;
    setSavingId(variantId);
    setError(null);
    setNotice(null);
    try {
      await apiJson<SellerProduct>(`/api/seller/products/${productId}/variants/${variantId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stockQuantity: Math.max(0, Math.floor(Number(draft.stockQuantity) || 0)),
          lowStockThreshold: Math.max(0, Math.floor(Number(draft.lowStockThreshold) || 0)),
          isActive: draft.isActive,
        }),
      });
      setNotice("Stock level updated.");
      await load();
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setSavingId(null);
    }
  }

  if (loading && products.length === 0) {
    return <p className="text-sm text-slate-500">Loading inventory…</p>;
  }

  return (
    <div className="space-y-4">
      {error && <Banner tone="error">{error}</Banner>}
      {notice && <Banner tone="success">{notice}</Banner>}
      {products.length === 0 ? (
        <div className="card p-6 text-sm text-slate-500">
          No products to manage yet. Add products from the Products tab first.
        </div>
      ) : (
        products.map((product) => (
          <section key={product.id} className="card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900">{product.name}</h3>
              <span className="text-xs text-slate-500">
                {product.sku} · {product.status}
              </span>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Variant</th>
                    <th className="py-2 pr-3">SKU</th>
                    <th className="py-2 pr-3">Stock</th>
                    <th className="py-2 pr-3">Low-stock alert</th>
                    <th className="py-2 pr-3">Active</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {product.variants.map((variant) => {
                    const draft = drafts[variant.id];
                    if (!draft) return null;
                    const stockNum = Number(draft.stockQuantity) || 0;
                    const thresholdNum = Number(draft.lowStockThreshold) || 0;
                    const low = stockNum <= thresholdNum;
                    return (
                      <tr key={variant.id}>
                        <td className="py-2 pr-3 text-slate-800">{variant.title}</td>
                        <td className="py-2 pr-3 font-mono text-xs text-slate-500">{variant.sku}</td>
                        <td className="py-2 pr-3">
                          <input
                            className="input w-24"
                            type="number"
                            min={0}
                            value={draft.stockQuantity}
                            onChange={(event) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [variant.id]: { ...prev[variant.id], stockQuantity: event.target.value },
                              }))
                            }
                          />
                        </td>
                        <td className="py-2 pr-3">
                          <input
                            className="input w-24"
                            type="number"
                            min={0}
                            value={draft.lowStockThreshold}
                            onChange={(event) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [variant.id]: {
                                  ...prev[variant.id],
                                  lowStockThreshold: event.target.value,
                                },
                              }))
                            }
                          />
                        </td>
                        <td className="py-2 pr-3">
                          <input
                            type="checkbox"
                            checked={draft.isActive}
                            onChange={(event) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [variant.id]: { ...prev[variant.id], isActive: event.target.checked },
                              }))
                            }
                          />
                          {low && (
                            <span className="badge ml-2 bg-red-100 text-red-700">Low</span>
                          )}
                        </td>
                        <td className="py-2 text-right">
                          <SubmitButton
                            type="button"
                            busy={savingId === variant.id}
                            onClick={() => void save(product.id, variant.id)}
                          >
                            Save
                          </SubmitButton>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ))
      )}
    </div>
  );
}
