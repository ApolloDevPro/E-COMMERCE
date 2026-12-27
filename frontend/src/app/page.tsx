import Link from "next/link";
import CategoryShelf from "@/components/CategoryShelf";
import FlashSaleSection from "@/components/FlashSaleSection";
import HeroCarousel from "@/components/HeroCarousel";
import ProductShelf from "@/components/ProductShelf";
import RecentlyViewed from "@/components/RecentlyViewed";
import { serverApiSafe } from "@/lib/server-api";
import type { HeroResponse, HomepageData } from "@/lib/types";

export const dynamic = "force-dynamic";

const EMPTY_HOMEPAGE: HomepageData = {
  featured: [],
  newArrivals: [],
  bestSellers: [],
  discounted: [],
  categories: { tree: [], totalProducts: 0, totalCategories: 0 },
  brands: [],
};

export default async function HomePage() {
  const [homeResult, heroResult] = await Promise.all([
    serverApiSafe<HomepageData>("/api/home"),
    serverApiSafe<HeroResponse>("/api/hero"),
  ]);
  const data = homeResult.ok ? homeResult.data : EMPTY_HOMEPAGE;
  const heroBanners = heroResult.ok ? heroResult.data.banners : [];
  const heroServerTime = heroResult.ok ? heroResult.data.serverTime : new Date().toISOString();
  const heroAutoplayMs = heroResult.ok ? heroResult.data.autoplayMs : 6000;

  return (
    <div>
      {/* Hero carousel — rounded corners matching product cards, compact height */}
      <HeroCarousel
        banners={heroBanners}
        newArrivals={data.newArrivals}
        categories={data.categories.tree}
        serverTime={heroServerTime}
        autoplayMs={heroAutoplayMs}
      />

      {/* Rest of page content */}
      <div className="pt-2">

      {!homeResult.ok && (
        <div className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          We could not load products right now. Please try again shortly.
        </div>
      )}

      <CategoryShelf categories={data.categories.tree} />

      {data.flashSale && data.flashSale.products.length > 0 && (
        <FlashSaleSection
          title={data.flashSale.title}
          endsAt={data.flashSale.endsAt}
          products={data.flashSale.products}
        />
      )}

      <ProductShelf
        title="Featured products"
        subtitle="Hand-picked by our team"
        products={data.featured}
        href="/shop"
      />
      <ProductShelf
        title="Special deals"
        subtitle="Discounted products while stocks last"
        products={data.discounted}
        href="/deals"
      />
      {data.popular && data.popular.length > 0 && (
        <ProductShelf
          title="Popular right now"
          subtitle="Most shopped products this season"
          products={data.popular}
          href="/shop?sort=popular"
        />
      )}
      <ProductShelf
        title="Best sellers"
        subtitle="What shoppers are buying most"
        products={data.bestSellers}
        href="/best-sellers"
      />
      {data.recommended && data.recommended.length > 0 && (
        <ProductShelf
          title="Recommended for you"
          subtitle="Top-rated picks from our catalogue"
          products={data.recommended}
          href="/shop?sort=rating"
        />
      )}
      <ProductShelf
        title="New arrivals"
        subtitle="Fresh on ShopKart"
        products={data.newArrivals}
        href="/new-arrivals"
      />

      <RecentlyViewed />

      {data.brands.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-lg font-bold text-slate-900 sm:text-xl">Shop by brand</h2>
          <div className="flex flex-wrap gap-2">
            {data.brands.map((brand) => (
              <Link
                key={brand.id}
                href={`/brand/${brand.slug}`}
                className="card px-4 py-2 text-sm font-medium text-slate-700 hover:border-orange-300 hover:text-orange-600"
              >
                {brand.name}
                <span className="ml-1 text-xs text-slate-400">({brand.productCount})</span>
              </Link>
            ))}
          </div>
        </section>
      )}
      </div> {/* end pt-2 wrapper */}
    </div>
  );
}
