import { redirect } from "next/navigation";
import AdminCouponsClient, { type AdminCouponRow } from "@/components/admin/AdminCouponsClient";
import { ServerApiError, serverApi, serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Coupons — Admin" };
export const dynamic = "force-dynamic";

export default async function AdminCouponsPage() {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/coupons");
  if (!me.data.permissions.includes("catalogue:manage")) redirect("/admin?denied=coupons");

  let coupons: AdminCouponRow[];
  try {
    coupons = await serverApi<AdminCouponRow[]>("/api/admin/coupons");
  } catch (error) {
    if (error instanceof ServerApiError && (error.status === 401 || error.status === 403)) {
      redirect("/login?next=/admin/coupons");
    }
    throw error;
  }

  return <AdminCouponsClient initial={coupons} />;
}
