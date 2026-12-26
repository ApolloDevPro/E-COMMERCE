"use client";

import Link from "next/link";
import { useState } from "react";

export type FilterCategoryOption = {
  id: string;
  name: string;
  slug: string;
  depth: number;
};

export type FilterBrandOption = {
  id: string;
  name: string;
  slug: string;
};

export type CatalogPresets = Partial<{
  category: string;
  brand: string;
  hasDiscount: string;
  sort: string;
  q: string;
}>;

export default function CatalogFilters({
  basePath,
  raw,
  preset,
  flatCategories,
  brands,
  currentSort,
}: {
  basePath: string;
  raw: Record<string, string>;
  preset: CatalogPresets;
  flatCategories: FilterCategoryOption[];
  brands: FilterBrandOption[];
  currentSort: string;
}) {
  const [open, setOpen] = useState(false);

  const activeCount = Object.entries(raw).filter(
    ([key, value]) => key !== "sort" && key !== "page" && value !== "",
  ).length;

  return (
    <aside className="w-full shrink-0 lg:w-64">
      <div className="card overflow-hidden lg:sticky lg:top-32">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="catalog-filters"
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left lg:hidden"
        >
          <span className="flex min-w-0 items-center gap-2 text-sm font-bold text-slate-900">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              className="h-4 w-4 shrink-0 text-orange-600"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 6h16M7 12h10M10 18h4"
              />
            </svg>
            Filters &amp; sort
            {activeCount > 0 && (
              <span className="badge bg-orange-100 text-orange-700">
                {activeCount} active
              </span>
            )}
          </span>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${
              open ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
          </svg>
        </button>

        <form
          id="catalog-filters"
          method="GET"
          action={basePath}
          className={`${
            open ? "block" : "hidden"
          } space-y-4 border-t border-slate-100 p-4 lg:block lg:border-t-0`}
        >
          {raw.q && !preset.q && <input type="hidden" name="q" value={raw.q} />}
          <div>
            <label htmlFor="f-sort" className="label">
              Sort by
            </label>
            <select id="f-sort" name="sort" defaultValue={currentSort} className="input">
              <option value="newest">Newest</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
              <option value="best_selling">Best selling</option>
              <option value="top_rated">Highest rated</option>
              <option value="popular">Most popular</option>
            </select>
          </div>
          {!preset.category && (
            <div>
              <label htmlFor="f-category" className="label">
                Category
              </label>
              <select
                id="f-category"
                name="category"
                defaultValue={raw.category ?? ""}
                className="input"
              >
                <option value="">All categories</option>
                {flatCategories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {"\u00A0\u00A0".repeat(c.depth)}
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {!preset.brand && (
            <div>
              <label htmlFor="f-brand" className="label">
                Brand
              </label>
              <select
                id="f-brand"
                name="brand"
                defaultValue={raw.brand ?? ""}
                className="input"
              >
                <option value="">All brands</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.slug}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="f-min" className="label">
                Min price
              </label>
              <input
                id="f-min"
                name="minPrice"
                type="number"
                min="0"
                defaultValue={raw.minPrice ?? ""}
                className="input"
                placeholder="0"
              />
            </div>
            <div>
              <label htmlFor="f-max" className="label">
                Max price
              </label>
              <input
                id="f-max"
                name="maxPrice"
                type="number"
                min="0"
                defaultValue={raw.maxPrice ?? ""}
                className="input"
                placeholder="Any"
              />
            </div>
          </div>
          <div>
            <label htmlFor="f-rating" className="label">
              Customer rating
            </label>
            <select
              id="f-rating"
              name="minRating"
              defaultValue={raw.minRating ?? ""}
              className="input"
            >
              <option value="">Any rating</option>
              <option value="4">4 stars &amp; up</option>
              <option value="3">3 stars &amp; up</option>
              <option value="2">2 stars &amp; up</option>
            </select>
          </div>
          <div>
            <label htmlFor="f-avail" className="label">
              Availability
            </label>
            <select
              id="f-avail"
              name="availability"
              defaultValue={raw.availability ?? ""}
              className="input"
            >
              <option value="">All items</option>
              <option value="in_stock">In stock</option>
              <option value="low_stock">Low stock</option>
              <option value="out_of_stock">Out of stock</option>
            </select>
          </div>
          {!preset.hasDiscount && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                name="hasDiscount"
                value="true"
                defaultChecked={raw.hasDiscount === "true"}
                className="h-4 w-4 rounded border-slate-300"
              />
              Discounted only
            </label>
          )}
          <div className="flex gap-2">
            <button type="submit" className="btn-primary flex-1">
              Apply
            </button>
            <Link href={basePath} className="btn-secondary">
              Clear
            </Link>
          </div>
        </form>
      </div>
    </aside>
  );
}
