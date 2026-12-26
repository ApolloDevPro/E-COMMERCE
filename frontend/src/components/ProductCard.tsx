import Link from "next/link";
import type { ProductCardData } from "@/lib/types";
import { formatMoney } from "@/lib/format";

import QuickAddButton from "@/components/QuickAddButton";

export default function ProductCard({ product }: { product: ProductCardData }) {
  const badge =
    product.availability === "out_of_stock"
      ? { text: "Out of stock", cls: "bg-slate-100 text-slate-600" }
      : product.availability === "low_stock"
        ? { text: `Low stock (${product.totalStock} left)`, cls: "bg-amber-100 text-amber-800" }
        : { text: "In stock", cls: "bg-emerald-100 text-emerald-700" };

  return (
    <div className="group card relative flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      <Link href={`/products/${product.slug}`} className="flex flex-1 flex-col">
      <div className="relative aspect-square overflow-hidden bg-slate-100">
        {product.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.image.url}
            alt={product.image.alt ?? product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-400">
            No image
          </div>
        )}
        {product.discountPercent > 0 && (
          <span className="absolute left-2 top-2 rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
            -{product.discountPercent}%
          </span>
        )}
        <span className={`badge absolute bottom-2 left-2 ${badge.cls}`}>{badge.text}</span>
      </div>
      <div className="flex flex-1 flex-col p-3">
        <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
          {product.brand?.name ?? product.category.name}
        </p>
        <h3 className="mt-1 line-clamp-2 text-xs font-semibold text-slate-900 group-hover:text-orange-600 sm:text-sm">
          {product.name}
        </h3>
        <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5">
          <span className="text-sm font-bold text-slate-900 sm:text-base">
            {formatMoney(product.currentPrice, product.currency)}
          </span>
          {product.discountPrice && product.discountPrice < product.price && (
            <span className="text-xs text-slate-400 line-through">
              {formatMoney(product.price, product.currency)}
            </span>
          )}
        </div>
        <div className="mt-auto pt-1 flex items-center gap-1 text-[11px] text-slate-500">
          {product.ratingCount > 0 ? (
            <>
              <span className="font-semibold text-amber-500">
                {"★".repeat(Math.round(product.ratingAvg))}
                {"☆".repeat(5 - Math.round(product.ratingAvg))}
              </span>
              <span>
                {product.ratingAvg.toFixed(1)} ({product.ratingCount})
              </span>
            </>
          ) : (
            <span>No reviews yet</span>
          )}
        </div>
      </div>
      </Link>
      <QuickAddButton productSlug={product.slug} inStock={product.inStock} />
    </div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="card flex flex-col overflow-hidden animate-pulse">
      <div className="aspect-square bg-slate-200" />
      <div className="flex flex-1 flex-col p-4 gap-2">
        <div className="h-3 w-16 rounded bg-slate-200" />
        <div className="h-4 w-full rounded bg-slate-200" />
        <div className="h-4 w-3/4 rounded bg-slate-200" />
        <div className="mt-auto h-5 w-24 rounded bg-slate-200" />
      </div>
    </div>
  );
}
