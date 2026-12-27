"use client";

import Link from "next/link";
import { useState } from "react";
import ProductCard from "@/components/ProductCard";
import { formatMoney } from "@/lib/format";
import type { ProductCardData } from "@/lib/types";

export default function CatalogGrid({ products }: { products: ProductCardData[] }) {
  const [view, setView] = useState<"grid" | "list">("grid");

  return (
    <div>
      <div className="mb-3 flex justify-end gap-1">
        <button
          type="button"
          onClick={() => setView("grid")}
          aria-pressed={view === "grid"}
          aria-label="Grid view"
          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
            view === "grid"
              ? "border-orange-500 bg-orange-50 text-orange-700"
              : "border-slate-200 bg-white text-slate-600 hover:border-orange-300"
          }`}
        >
          Grid
        </button>
        <button
          type="button"
          onClick={() => setView("list")}
          aria-pressed={view === "list"}
          aria-label="List view"
          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
            view === "list"
              ? "border-orange-500 bg-orange-50 text-orange-700"
              : "border-slate-200 bg-white text-slate-600 hover:border-orange-300"
          }`}
        >
          List
        </button>
      </div>

      {view === "grid" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {products.map((product) => (
            <li key={product.id} className="flex items-center gap-3 p-3">
              <Link
                href={`/products/${product.slug}`}
                className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100"
              >
                {product.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={product.image.url}
                    alt={product.image.alt ?? product.name}
                    className="h-full w-full object-cover"
                  />
                ) : null}
              </Link>
              <div className="min-w-0 flex-1">
                <Link
                  href={`/products/${product.slug}`}
                  className="line-clamp-1 text-sm font-semibold text-slate-900 hover:text-orange-600"
                >
                  {product.name}
                </Link>
                <p className="text-xs text-slate-500">
                  {product.category.name}
                  {product.ratingCount > 0 &&
                    ` · ${product.ratingAvg.toFixed(1)} ★ (${product.ratingCount})`}
                </p>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="text-sm font-bold text-slate-900">
                    {formatMoney(product.currentPrice, product.currency)}
                  </span>
                  {product.discountPrice && product.discountPrice < product.price && (
                    <span className="text-xs text-slate-400 line-through">
                      {formatMoney(product.price, product.currency)}
                    </span>
                  )}
                </div>
              </div>
              <Link
                href={`/products/${product.slug}`}
                className="btn-primary hidden px-3 py-1.5 text-xs sm:inline-flex"
              >
                View
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
