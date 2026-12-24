import { redirect } from "next/navigation";
import AdminBannersClient from "@/components/AdminBannersClient";
import { ServerApiError, serverApi, serverApiSafe } from "@/lib/server-api";
import type {
  AdminBannersResponse,
  CategoriesResult,
} from "@/lib/types";

export const metadata = { title: "Hero banners" };
export const dynamic = "force-dynamic";

type AdminProfile = {
  fullName: string;
  status: string;
  permissions: string[];
};

export default async function AdminBannersPage() {
  const me = await serverApiSafe<AdminProfile>("/api/me");
  if (!me.ok) {
    if (me.status === 401 || me.status === 403) {
      redirect("/login?next=/admin/banners");
    }
    throw new Error(me.message);
  }
  if (me.data.status !== "ACTIVE" || !me.data.permissions.includes("content:manage")) {
    redirect("/account");
  }

  let data: AdminBannersResponse;
  let categories: CategoriesResult;
  try {
    [data, categories] = await Promise.all([
      serverApi<AdminBannersResponse>("/api/admin/banners"),
      serverApi<CategoriesResult>("/api/categories"),
    ]);
  } catch (error) {
    if (
      error instanceof ServerApiError &&
      (error.status === 401 || error.status === 403)
    ) {
      redirect("/login?next=/admin/banners");
    }
    throw error;
  }

  return (
    <AdminBannersClient
      initial={data}
      categories={categories.tree}
      adminName={me.data.fullName}
    />
  );
}
