import { redirect } from "next/navigation";
import AdminProductsClient from "@/components/admin/AdminProductsClient";
import { ServerApiError, serverApi, serverApiSafe } from "@/lib/server-api";
import type { ProductListResult } from "@/lib/types";

export const metadata = { title: "Products — Admin" };
export const dynamic = "force-dynamic";

type SimpleCategory = { id: string; name: string; parent: { id: string; name: string } | null };
type SimpleBrand = { id: string; name: string };

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/products");
  if (!me.data.permissions.includes("catalogue:manage")) redirect("/admin?denied=products");

  const params = await searchParams;
  const page = params.page ?? "1";
  const q = params.q ?? "";
  const status = params.status ?? "";
  const openNewOnLoad = params.new === "1";

  const qs = new URLSearchParams({
    pageSize: "20",
    page,
    ...(q ? { q } : {}),
    ...(status ? { status } : {}),
  }).toString();

  let result: ProductListResult;
  let categories: SimpleCategory[];
  let brands: SimpleBrand[];
  try {
    [result, categories, brands] = await Promise.all([
      serverApi<ProductListResult>(`/api/admin/products?${qs}`),
      serverApi<SimpleCategory[]>("/api/admin/categories"),
      serverApi<SimpleBrand[]>("/api/admin/brands"),
    ]);
  } catch (error) {
    if (error instanceof ServerApiError && (error.status === 401 || error.status === 403)) {
      redirect("/login?next=/admin/products");
    }
    throw error;
  }

  return (
    <AdminProductsClient
      initial={result}
      categories={categories}
      brands={brands}
      query={q}
      statusFilter={status}
      openNewOnLoad={openNewOnLoad}
    />
  );
}
