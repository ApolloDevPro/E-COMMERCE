import CatalogView from "@/components/CatalogView";

export const metadata = { title: "New arrivals" };

export default async function NewArrivalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return (
    <CatalogView
      title="New arrivals"
      description="The latest products added to ShopKart."
      params={params}
      basePath="/new-arrivals"
      preset={{ sort: "newest" }}
    />
  );
}
