import Link from "next/link";
import ProductCard from "@/components/ProductCard";
import { ServerApiError, serverApi } from "@/lib/server-api";
import type {
  BrandPublic,
  CategoriesResult,
  CategoryNode,
  ProductListResult,
} from "@/lib/types";

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function flattenCategories(
  nodes: CategoryNode[],
  depth = 0,
): Array<{ id: string; name: string; slug: string; depth: number }> {
  const out: Array<{ id: string; name: string; slug: string; depth: number }> = [];
  for (const node of nodes) {
    out.push({ id: node.id, name: node.name, slug: node.slug, depth });
    out.push(...flattenCategories(node.children, depth + 1));
  }
  return out;
}

export default async function CatalogView({
  title,
  description,
  params,
  basePath,
  preset = {},
}: {
  title: string;
  description?: string;
  params: Params;
  basePath: string;
  preset?: Partial<{
    category: string;
    brand: string;
    hasDiscount: string;
    sort: string;
    q: string;
  }>;
}) {
  const raw: Record<string, string> = {};
  for (const key of [
    "q",
    "category",
    "brand",
    "color",
    "size",
    "minPrice",
    "maxPrice",
    "minRating",
    "availability",
    "inStock",
    "hasDiscount",
    "sort",
    "page",
    "pageSize",
  ]) {
    const value = first(params[key]);
    if (value !== undefined && value !== "") raw[key] = value;
  }
  const effective: Record<string, string> = { ...raw };
  for (const [key, value] of Object.entries(preset)) {
    if (value) effective[key] = value;
  }

  const load = async (query: Record<string, string>) => {
    const qs = new URLSearchParams(query).toString();
    return Promise.all([
      serverApi<ProductListResult>(`/api/products${qs ? `?${qs}` : ""}`),
      serverApi<CategoriesResult>("/api/categories"),
      serverApi<BrandPublic[]>("/api/brands"),
    ]);
  };

  const fallback: Record<string, string> = {};
  for (const [key, value] of Object.entries(preset)) {
    if (value) fallback[key] = value;
  }

  let result: ProductListResult;
  let categories: CategoriesResult;
  let brands: BrandPublic[];
  try {
    [result, categories, brands] = await load(effective);
  } catch (error) {
    if (
      !(error instanceof ServerApiError) ||
      error.status !== 422 ||
      Object.keys(effective).length === Object.keys(fallback).length
    ) {
      throw error;
    }
    [result, categories, brands] = await load(fallback);
  }
  const flatCategories = flattenCategories(categories.tree);

  const pageLink = (page: number) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(raw)) {
      if (key !== "page" && value) search.set(key, value);
    }
    for (const [key, value] of Object.entries(preset)) {
      if (value && key !== "page") search.set(key, value);
    }
    if (page > 1) search.set("page", String(page));
    const qs = search.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const pageNumbers: number[] = [];
  const totalPages = result.pagination.totalPages;
  const start = Math.max(1, result.pagination.page - 2);
  const end = Math.min(totalPages, result.pagination.page + 2);
  for (let p = start; p <= end; p += 1) pageNumbers.push(p);

  return (
    <div>
      <nav className="mb-2 text-xs text-slate-500">
        <Link href="/" className="hover:text-orange-600">Home</Link>
        <span className="mx-1">/</span>
        <span className="text-slate-700">{title}</span>
      </nav>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
        <p className="mt-2 text-sm text-slate-500">
          {result.pagination.total} product{result.pagination.total === 1 ? "" : "s"} found
        </p>
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        <aside className="w-full shrink-0 lg:w-64">
          <form method="GET" action={basePath} className="card space-y-4 p-4">
            {raw.q && !preset.q && <input type="hidden" name="q" value={raw.q} />}
            <div>
              <label htmlFor="f-sort" className="label">Sort by</label>
              <select id="f-sort" name="sort" defaultValue={result.sort} className="input">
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
                <label htmlFor="f-category" className="label">Category</label>
                <select id="f-category" name="category" defaultValue={raw.category ?? ""} className="input">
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
                <label htmlFor="f-brand" className="label">Brand</label>
                <select id="f-brand" name="brand" defaultValue={raw.brand ?? ""} className="input">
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
                <label htmlFor="f-min" className="label">Min price</label>
                <input id="f-min" name="minPrice" type="number" min="0" defaultValue={raw.minPrice ?? ""} className="input" placeholder="0" />
              </div>
              <div>
                <label htmlFor="f-max" className="label">Max price</label>
                <input id="f-max" name="maxPrice" type="number" min="0" defaultValue={raw.maxPrice ?? ""} className="input" placeholder="Any" />
              </div>
            </div>
            <div>
              <label htmlFor="f-rating" className="label">Customer rating</label>
              <select id="f-rating" name="minRating" defaultValue={raw.minRating ?? ""} className="input">
                <option value="">Any rating</option>
                <option value="4">4 stars &amp; up</option>
                <option value="3">3 stars &amp; up</option>
                <option value="2">2 stars &amp; up</option>
              </select>
            </div>
            <div>
              <label htmlFor="f-avail" className="label">Availability</label>
              <select id="f-avail" name="availability" defaultValue={raw.availability ?? ""} className="input">
                <option value="">All items</option>
                <option value="in_stock">In stock</option>
                <option value="low_stock">Low stock</option>
                <option value="out_of_stock">Out of stock</option>
              </select>
            </div>
            {!preset.hasDiscount && (
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" name="hasDiscount" value="true" defaultChecked={raw.hasDiscount === "true"} className="h-4 w-4 rounded border-slate-300" />
                Discounted only
              </label>
            )}
            <div className="flex gap-2">
              <button type="submit" className="btn-primary flex-1">Apply</button>
              <Link href={basePath} className="btn-secondary">Clear</Link>
            </div>
          </form>
        </aside>

        <div className="min-w-0 flex-1">
          {result.items.length === 0 ? (
            <div className="card p-10 text-center">
              <p className="text-lg font-semibold text-slate-900">No products found</p>
              <p className="mt-1 text-sm text-slate-500">
                Try a different search term, category or price range.
              </p>
              <Link href="/shop" className="btn-primary mt-4">Browse all products</Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                {result.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
              {totalPages > 1 && (
                <nav className="mt-8 flex items-center justify-center gap-1" aria-label="Pagination">
                  {result.pagination.hasPrevious && (
                    <Link href={pageLink(result.pagination.page - 1)} className="btn-secondary px-3 py-1.5">
                      Previous
                    </Link>
                  )}
                  {start > 1 && (
                    <>
                      <Link href={pageLink(1)} className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-white">1</Link>
                      {start > 2 && <span className="px-1 text-slate-400">…</span>}
                    </>
                  )}
                  {pageNumbers.map((p) => (
                    <Link
                      key={p}
                      href={pageLink(p)}
                      aria-current={p === result.pagination.page ? "page" : undefined}
                      className={
                        p === result.pagination.page
                          ? "rounded-lg bg-orange-600 px-3 py-1.5 text-sm font-semibold text-white"
                          : "rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-white"
                      }
                    >
                      {p}
                    </Link>
                  ))}
                  {end < totalPages && (
                    <>
                      {end < totalPages - 1 && <span className="px-1 text-slate-400">…</span>}
                      <Link href={pageLink(totalPages)} className="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-white">
                        {totalPages}
                      </Link>
                    </>
                  )}
                  {result.pagination.hasNext && (
                    <Link href={pageLink(result.pagination.page + 1)} className="btn-secondary px-3 py-1.5">
                      Next
                    </Link>
                  )}
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
