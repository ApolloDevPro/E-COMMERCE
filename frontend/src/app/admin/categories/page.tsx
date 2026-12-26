import { redirect } from "next/navigation";
import AdminCategoriesClient, { type AdminCategoryRow } from "@/components/admin/AdminCategoriesClient";
import { ServerApiError, serverApi, serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Categories — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/categories");
  if (!me.data.permissions.includes("catalogue:manage")) redirect("/admin?denied=categories");

  const params = await searchParams;
  let categories: AdminCategoryRow[];
  try {
    categories = await serverApi<AdminCategoryRow[]>("/api/admin/categories");
  } catch (error) {
    if (error instanceof ServerApiError && (error.status === 401 || error.status === 403)) {
      redirect("/login?next=/admin/categories");
    }
    throw error;
  }

  return <AdminCategoriesClient initial={categories} openNewOnLoad={params.new === "1"} />;
}
