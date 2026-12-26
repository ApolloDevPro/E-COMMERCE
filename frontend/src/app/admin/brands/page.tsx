import { redirect } from "next/navigation";
import AdminBrandsClient, { type AdminBrandRow } from "@/components/admin/AdminBrandsClient";
import { ServerApiError, serverApi, serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Brands — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminBrandsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/brands");
  if (!me.data.permissions.includes("catalogue:manage")) redirect("/admin?denied=brands");

  const params = await searchParams;
  let brands: AdminBrandRow[];
  try {
    brands = await serverApi<AdminBrandRow[]>("/api/admin/brands");
  } catch (error) {
    if (error instanceof ServerApiError && (error.status === 401 || error.status === 403)) {
      redirect("/login?next=/admin/brands");
    }
    throw error;
  }

  return <AdminBrandsClient initial={brands} openNewOnLoad={params.new === "1"} />;
}
