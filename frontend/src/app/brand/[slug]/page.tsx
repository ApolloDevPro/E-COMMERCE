import CatalogView from "@/components/CatalogView";
import { serverApiPublic } from "@/lib/server-api";
import type { BrandPublic } from "@/lib/types";

export default async function BrandPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const brands = await serverApiPublic<BrandPublic[]>("/api/brands", 60, ["catalog", "brands"]);
  const brand = brands.find((b) => b.slug === slug);

  return (
    <CatalogView
      title={brand?.name ?? "Brand"}
      description={
        brand ? `Shop ${brand.name} products at ShopKart.` : "Browse products from this brand."
      }
      params={query}
      basePath={`/brand/${slug}`}
      preset={{ brand: slug }}
    />
  );
}
