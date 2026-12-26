import Link from "next/link";
import CatalogFilters from "@/components/CatalogFilters";
import ProductCard from "@/components/ProductCard";
import { ServerApiError, serverApiPublic } from "@/lib/server-api";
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
      serverApiPublic<ProductListResult>(`/api/products${qs ? `?${qs}` : ""}`, 30, [
        "catalog",
        "products",
      ]),
      serverApiPublic<CategoriesResult>("/api/categories", 60, ["catalog", "categories"]),
      serverApiPublic<BrandPublic[]>("/api/brands", 60, ["catalog", "brands"]),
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
      <nav className="mb-2 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-slate-500">
        <Link href="/" className="hover:text-orange-600">Home</Link>
        <span>/</span>
        <span className="line-clamp-1 text-slate-700">{title}</span>
      </nav>
      <div className="mb-4 sm:mb-6">
        <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
        <p className="mt-2 text-sm text-slate-500">
          {result.pagination.total} product{result.pagination.total === 1 ? "" : "s"} found
        </p>
      </div>

      <div className="flex flex-col gap-4 sm:gap-6 lg:flex-row">
        <CatalogFilters
          basePath={basePath}
          raw={raw}
          preset={preset}
          flatCategories={flatCategories}
          brands={brands}
          currentSort={result.sort}
        />

        <div className="min-w-0 flex-1">
          {result.items.length === 0 ? (
            <div className="card p-6 text-center sm:p-10">
              <p className="text-lg font-semibold text-slate-900">No products found</p>
              <p className="mt-1 text-sm text-slate-500">
                Try a different search term, category or price range.
              </p>
              <Link href="/shop" className="btn-primary mt-4">Browse all products</Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
                {result.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
              {totalPages > 1 && (
                <nav className="mt-6 flex flex-wrap items-center justify-center gap-1 sm:mt-8" aria-label="Pagination">
                  {result.pagination.hasPrevious && (
                    <Link href={pageLink(result.pagination.page - 1)} className="btn-secondary px-2.5 py-1.5 text-xs sm:px-3 sm:text-sm">
                      Previous
                    </Link>
                  )}
                  {start > 1 && (
                    <>
                      <Link href={pageLink(1)} className="rounded-lg px-2.5 py-1.5 text-sm text-slate-600 hover:bg-white sm:px-3">1</Link>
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
                          ? "rounded-lg bg-orange-600 px-2.5 py-1.5 text-sm font-semibold text-white sm:px-3"
                          : "rounded-lg px-2.5 py-1.5 text-sm text-slate-600 hover:bg-white sm:px-3"
                      }
                    >
                      {p}
                    </Link>
                  ))}
                  {end < totalPages && (
                    <>
                      {end < totalPages - 1 && <span className="px-1 text-slate-400">…</span>}
                      <Link href={pageLink(totalPages)} className="rounded-lg px-2.5 py-1.5 text-sm text-slate-600 hover:bg-white sm:px-3">
                        {totalPages}
                      </Link>
                    </>
                  )}
                  {result.pagination.hasNext && (
                    <Link href={pageLink(result.pagination.page + 1)} className="btn-secondary px-2.5 py-1.5 text-xs sm:px-3 sm:text-sm">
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
