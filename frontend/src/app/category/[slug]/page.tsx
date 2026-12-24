import CatalogView from "@/components/CatalogView";
import { serverApi } from "@/lib/server-api";
import type { CategoriesResult, CategoryNode } from "@/lib/types";

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const { tree } = await serverApi<CategoriesResult>("/api/categories");

  const find = (nodes: CategoryNode[]): CategoryNode | null => {
    for (const node of nodes) {
      if (node.slug === slug) return node;
      const inner = find(node.children);
      if (inner) return inner;
    }
    return null;
  };
  const category = find(tree);

  return (
    <CatalogView
      title={category?.name ?? "Category"}
      description={
        category
          ? `Shop ${category.name} at ShopKart.`
          : "Browse products in this category."
      }
      params={query}
      basePath={`/category/${slug}`}
      preset={{ category: slug }}
    />
  );
}
