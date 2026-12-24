import CatalogView from "@/components/CatalogView";

export const metadata = { title: "Shop all products" };

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return (
    <CatalogView
      title="Shop all products"
      description="Browse the full ShopKart catalogue."
      params={params}
      basePath="/shop"
    />
  );
}
