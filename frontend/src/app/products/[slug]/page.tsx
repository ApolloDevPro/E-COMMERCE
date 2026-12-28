import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import ProductCard from "@/components/ProductCard";
import ProductGallery from "@/components/ProductGallery";
import ProductPurchase from "@/components/ProductPurchase";
import ProductReviews from "@/components/ProductReviews";
import RecentlyViewedTracker from "@/components/RecentlyViewedTracker";
import ShareButtons from "@/components/ShareButtons";
import { formatMoney, availabilityText } from "@/lib/format";
import { ServerApiError, serverApi } from "@/lib/server-api";
import type { ProductDetail } from "@/lib/types";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  try {
    const { slug } = await params;
    const product = await serverApi<ProductDetail>(
      `/api/products/${encodeURIComponent(slug)}`,
    );
    return {
      title: product.metaTitle || product.name,
      description: product.metaDescription || product.description.slice(0, 160),
      openGraph: {
        title: product.metaTitle || product.name,
        description: product.metaDescription || product.description.slice(0, 160),
        images: product.images[0]?.url ? [{ url: product.images[0].url }] : undefined,
      },
    };
  } catch {
    return { title: "Product not found" };
  }
}

function specEntries(specs: unknown): Array<[string, string]> {
  if (!specs || typeof specs !== "object" || Array.isArray(specs)) return [];
  return Object.entries(specs as Record<string, unknown>).map(([key, value]) => [
    key,
    typeof value === "string" ? value : String(value),
  ]);
}

function dimensionText(dimensions: unknown): string | null {
  if (!dimensions || typeof dimensions !== "object" || Array.isArray(dimensions)) return null;
  const d = dimensions as Record<string, unknown>;
  const parts: string[] = [];
  if (typeof d.lengthCm === "number") parts.push(`L ${d.lengthCm} cm`);
  if (typeof d.widthCm === "number") parts.push(`W ${d.widthCm} cm`);
  if (typeof d.heightCm === "number") parts.push(`H ${d.heightCm} cm`);
  return parts.length > 0 ? parts.join(" × ") : null;
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let product: ProductDetail;
  try {
    product = await serverApi<ProductDetail>(
      `/api/products/${encodeURIComponent(slug)}`,
    );
  } catch (error) {
    if (error instanceof ServerApiError && error.status === 404) notFound();
    throw error;
  }

  const wishlisted = product.wishlisted;

  const specs = specEntries(product.specifications);
  const dims = dimensionText(product.dimensions);

  return (
    <div>
      <nav className="mb-4 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-xs text-slate-500">
        <Link href="/" className="hover:text-orange-600">Home</Link>
        <span>/</span>
        <Link href={`/category/${product.category.slug}`} className="hover:text-orange-600">
          {product.category.name}
        </Link>
        <span>/</span>
        <span className="line-clamp-1 max-w-full text-slate-700">{product.name}</span>
      </nav>

      <div className="grid gap-6 sm:gap-8 lg:grid-cols-2">
        <ProductGallery images={product.images} name={product.name} />

        <div>
          {product.brand && (
            <Link
              href={`/brand/${product.brand.slug}`}
              className="text-xs font-semibold uppercase tracking-wide text-orange-600 hover:text-orange-700"
            >
              {product.brand.name}
            </Link>
          )}
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">{product.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-500">
            {product.ratingCount > 0 ? (
              <span className="flex items-center gap-1">
                <span className="text-amber-500">
                  {"★".repeat(Math.round(product.ratingAvg))}
                  {"☆".repeat(5 - Math.round(product.ratingAvg))}
                </span>
                <span>
                  {product.ratingAvg.toFixed(1)} ({product.ratingCount} review
                  {product.ratingCount === 1 ? "" : "s"})
                </span>
              </span>
            ) : (
              <span>No reviews yet</span>
            )}
            <span>SKU: {product.sku}</span>
            <span>{availabilityText(product.availability)}</span>
          </div>
          {product.seller && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
              <span className="text-slate-500">Sold by</span>
              <span className="font-semibold text-slate-900">{product.seller.businessName}</span>
              <span className="badge bg-emerald-100 text-emerald-700">Verified seller</span>
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-2xl font-black text-slate-900 sm:text-3xl">
              {formatMoney(product.currentPrice, product.currency)}
            </span>
            {product.discountPrice && product.discountPrice < product.price && (
              <>
                <span className="text-base text-slate-400 line-through">
                  {formatMoney(product.price, product.currency)}
                </span>
                <span className="badge bg-red-100 text-red-700">
                  Save {product.discountPercent}%
                </span>
              </>
            )}
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-600">{product.description}</p>

          <div className="mt-6">
            <ProductPurchase
              productId={product.id}
              productSlug={product.slug}
              name={product.name}
              currency={product.currency}
              variants={product.variants}
              initialWishlisted={wishlisted}
            />
          </div>
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:gap-6 lg:mt-10 lg:grid-cols-2">
        <section className="card p-4 sm:p-5">
          <h2 className="text-lg font-bold text-slate-900">Product details</h2>
          <h3 className="mt-4 text-sm font-semibold text-slate-800">Description</h3>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">{product.description}</p>
          {(dims || product.weightGrams) && (
            <div className="mt-4 text-sm text-slate-600">
              {product.weightGrams != null && <p>Weight: {product.weightGrams} g</p>}
              {dims && <p>Dimensions: {dims}</p>}
            </div>
          )}
        </section>

        <section className="card p-4 sm:p-5">
          <h2 className="text-lg font-bold text-slate-900">Specifications</h2>
          {specs.length > 0 ? (
            <dl className="mt-3 divide-y divide-slate-100 text-sm">
              {specs.map(([key, value]) => (
                <div key={key} className="grid grid-cols-2 gap-3 py-2">
                  <dt className="font-medium text-slate-500">{key}</dt>
                  <dd className="text-slate-800">{value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No specifications recorded for this product.</p>
          )}
        </section>
      </div>

      <section className="mt-8">
        <h2 className="text-lg font-bold text-slate-900">
          Customer reviews {product.ratingCount > 0 && `(${product.ratingCount})`}
        </h2>
        <div className="mt-3">
          <ShareButtons title={product.name} url={`/products/${product.slug}`} />
        </div>
        <ProductReviews slug={product.slug} initialReviews={product.reviews} />
      </section>

      <RecentlyViewedTracker
        product={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          currentPrice: product.currentPrice,
          price: product.price,
          discountPrice: product.discountPrice,
          discountPercent: product.discountPercent,
          currency: product.currency,
          sku: product.sku,
          status: product.status,
          isFeatured: product.isFeatured,
          ratingAvg: product.ratingAvg,
          ratingCount: product.ratingCount,
          salesCount: product.salesCount,
          image: product.images[0]
            ? { url: product.images[0].url, alt: product.images[0].alt }
            : null,
          category: {
            id: product.category.id,
            name: product.category.name,
            slug: product.category.slug,
          },
          brand: product.brand,
          inStock: product.inStock,
          totalStock: product.variants.reduce((sum, v) => sum + v.stockQuantity, 0),
          availability: product.availability,
          colors: [],
          sizes: [],
          createdAt: product.createdAt,
        }}
      />

      {product.related.length > 0 && (
        <section className="mt-10 sm:mt-12">
          <h2 className="mb-3 text-lg font-bold text-slate-900 sm:mb-4 sm:text-xl">You may also like</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {product.related.map((related) => (
              <ProductCard key={related.id} product={related} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
