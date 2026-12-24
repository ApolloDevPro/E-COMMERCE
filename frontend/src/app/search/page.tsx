import CatalogView from "@/components/CatalogView";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = Array.isArray(params.q) ? params.q[0] : params.q;
  const term = q?.trim() ?? "";
  return (
    <CatalogView
      title={term ? `Search results for "${term}"` : "Search ShopKart"}
      description={
        term
          ? "Results match product names, SKUs, brands, categories and descriptions."
          : "Type a product name, brand or category into the search bar above."
      }
      params={params}
      basePath="/search"
    />
  );
}
