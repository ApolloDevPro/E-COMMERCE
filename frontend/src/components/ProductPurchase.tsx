"use client";

import { apiFetch } from "@/lib/api";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatMoney } from "@/lib/format";

type VariantOption = {
  id: string;
  title: string;
  sku: string;
  size: string | null;
  color: string | null;
  model: string | null;
  material: string | null;
  storageCapacity: string | null;
  price: number;
  stockQuantity: number;
  isActive: boolean;
  availability: string;
  maxQuantity: number;
};

export default function ProductPurchase({
  productId,
  productSlug,
  name,
  currency,
  variants,
  initialWishlisted,
}: {
  productId: string;
  productSlug: string;
  name: string;
  currency: string;
  variants: VariantOption[];
  initialWishlisted: boolean;
}) {
  const router = useRouter();
  const activeVariants = variants.filter((v) => v.isActive);
  const defaultVariant =
    activeVariants.find((v) => v.stockQuantity > 0) ?? activeVariants[0] ?? variants[0];
  const [variantId, setVariantId] = useState(defaultVariant?.id ?? "");
  const selected = activeVariants.find((v) => v.id === variantId) ?? defaultVariant;
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [wishBusy, setWishBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wishlisted, setWishlisted] = useState(initialWishlisted);

  if (!selected) {
    return (
      <div className="rounded-lg bg-slate-100 p-4 text-sm text-slate-600">
        This product is not currently available for purchase.
      </div>
    );
  }

  const maxQty = selected.isActive
    ? Math.min(selected.maxQuantity, 99)
    : 0;
  const outOfStock = maxQty <= 0;

  async function addToCart() {
    setBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId: selected.id, quantity }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Could not add the item to your cart");
        return;
      }
      const count = json.data?.summary?.itemCount ?? 0;
      setMessage(`${name} added to your cart. Cart now has ${count} item${count === 1 ? "" : "s"}.`);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleWishlist() {
    setWishBusy(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch("/api/wishlists/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, variantId: selected.id }),
      });
      const json = await res.json();
      if (res.status === 401) {
        router.push(`/login?next=/products/${productSlug}`);
        return;
      }
      if (!res.ok) {
        setError(json?.error?.message ?? "Could not update your wishlist");
        return;
      }
      setWishlisted(Boolean(json.data?.wishlisted));
      setMessage(json.data?.wishlisted ? "Saved to your wishlist." : "Removed from your wishlist.");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setWishBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="label mb-0">
            {selected.title && selected.title !== "Default" ? "Option" : "Selection"}
          </span>
          <span className="text-xs text-slate-500">SKU: {selected.sku}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {activeVariants.map((variant) => {
            const isSelected = variant.id === selected.id;
            const disabled = variant.stockQuantity <= 0;
            return (
              <button
                key={variant.id}
                type="button"
                onClick={() => {
                  setVariantId(variant.id);
                  setQuantity(1);
                  setMessage(null);
                  setError(null);
                }}
                disabled={disabled}
                className={`rounded-lg border px-3 py-2 text-left text-sm transition ${
                  isSelected
                    ? "border-orange-600 bg-orange-50 text-orange-800"
                    : "border-slate-300 bg-white text-slate-700 hover:border-orange-300"
                } ${disabled ? "cursor-not-allowed opacity-50 line-through" : ""}`}
              >
                <span className="block font-medium">{variant.title}</span>
                <span className="block text-xs text-slate-500">
                  {formatMoney(variant.price, currency)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-3 text-sm">
        <span
          className={`badge ${
            outOfStock
              ? "bg-slate-100 text-slate-600"
              : selected.availability === "low_stock"
                ? "bg-amber-100 text-amber-800"
                : "bg-emerald-100 text-emerald-700"
          }`}
        >
          {outOfStock
            ? "Out of stock"
            : selected.availability === "low_stock"
              ? `Low stock — ${selected.stockQuantity} left`
              : "In stock"}
        </span>
        <span className="text-base font-bold text-slate-900">
          {formatMoney(selected.price, currency)}
        </span>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-24 sm:w-28">
          <label htmlFor="quantity" className="label">Quantity</label>
          <input
            id="quantity"
            type="number"
            min={1}
            max={Math.max(1, maxQty)}
            value={quantity}
            disabled={outOfStock}
            onChange={(e) => {
              const next = Number.parseInt(e.target.value, 10);
              if (Number.isNaN(next)) {
                setQuantity(1);
                return;
              }
              setQuantity(Math.max(1, Math.min(maxQty || 1, next)));
            }}
            className="input"
          />
        </div>
        <button
          type="button"
          onClick={addToCart}
          disabled={outOfStock || busy}
          className="btn-primary min-w-0 flex-1"
        >
          {busy ? "Adding..." : outOfStock ? "Out of stock" : "Add to cart"}
        </button>
        <button
          type="button"
          onClick={toggleWishlist}
          disabled={wishBusy}
          className="btn-secondary w-full sm:w-auto"
        >
          {wishBusy ? "Saving..." : wishlisted ? "Saved to wishlist" : "Add to wishlist"}
        </button>
      </div>

      {message && (
        <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
        <p>
          <strong>Delivery:</strong> available across Uganda. Exact delivery fees and time are
          confirmed at checkout based on your district and chosen method.
        </p>
        <p className="mt-1">
          <strong>Returns:</strong> eligible items can be returned within the return window from
          your order page. See our returns policy for details.
        </p>
      </div>
    </div>
  );
}
