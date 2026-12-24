import CatalogView from "@/components/CatalogView";

export const metadata = { title: "Deals & discounts" };

export default async function DealsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return (
    <CatalogView
      title="Today's deals"
      description="Products with an active price reduction."
      params={params}
      basePath="/deals"
      preset={{ hasDiscount: "true" }}
    />
  );
}
