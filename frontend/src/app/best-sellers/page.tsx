import CatalogView from "@/components/CatalogView";

export const metadata = { title: "Best sellers" };

export default async function BestSellersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return (
    <CatalogView
      title="Best sellers"
      description="The products shoppers buy most on ShopKart."
      params={params}
      basePath="/best-sellers"
      preset={{ sort: "best_selling" }}
    />
  );
}
