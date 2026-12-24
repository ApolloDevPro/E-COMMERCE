"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiFetch } from "@/lib/api";

type Props = {
  productSlug: string;
  inStock: boolean;
};

export default function QuickAddButton({ productSlug, inStock }: Props) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "loading" | "added" | "choose">("idle");

  if (!inStock) return null;

  async function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setState("loading");
    try {
      // Fetch product detail to discover available variants
      const res = await apiFetch(`/api/products/${encodeURIComponent(productSlug)}`);
      const json = await res.json().catch(() => null);
      const variants: Array<{ id: string; isActive: boolean; stockQuantity: number }> =
        json?.data?.variants ?? [];
      const available = variants.filter((v) => v.isActive && v.stockQuantity > 0);

      if (available.length === 0) {
        // No stock found — reset silently; badge on card already says in-stock
        setState("idle");
        return;
      }

      if (available.length > 1) {
        // Multiple variants — user must choose on the product page
        setState("choose");
        setTimeout(() => setState("idle"), 1500);
        router.push(`/products/${productSlug}`);
        return;
      }

      // Single variant — add directly
      const addRes = await apiFetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId: available[0].id, quantity: 1 }),
      });

      if (addRes.ok) {
        setState("added");
        router.refresh();
        setTimeout(() => setState("idle"), 1800);
      } else {
        // Fallback: send to product page
        setState("choose");
        setTimeout(() => setState("idle"), 1500);
        router.push(`/products/${productSlug}`);
      }
    } catch {
      setState("idle");
    }
  }

  const label =
    state === "loading"
      ? "Adding…"
      : state === "added"
        ? "✓ Added!"
        : state === "choose"
          ? "Choose options"
          : "Add to cart";

  const colorCls =
    state === "added"
      ? "bg-emerald-500 text-white"
      : state === "choose"
        ? "bg-slate-700 text-white"
        : "bg-orange-600 text-white hover:bg-orange-700 active:bg-orange-800";

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={state === "loading" || state === "added"}
      aria-label={`${label} — ${productSlug}`}
      className={[
        "absolute bottom-0 left-0 right-0",
        "translate-y-full group-hover:translate-y-0",
        "py-2.5 text-xs font-bold",
        "transition-all duration-200",
        "disabled:cursor-not-allowed disabled:opacity-80",
        colorCls,
      ].join(" ")}
    >
      {label}
    </button>
  );
}
