import { redirect } from "next/navigation";
import AdminReviewsClient, { type AdminReviewRow } from "@/components/admin/AdminReviewsClient";
import { ServerApiError, serverApi, serverApiSafe } from "@/lib/server-api";

export const metadata = { title: "Review Moderation — Admin" };
export const dynamic = "force-dynamic";

type ReviewsResponse = {
  reviews: AdminReviewRow[];
  counts: Record<string, number>;
};

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const me = await serverApiSafe<{ permissions: string[] }>("/api/me");
  if (!me.ok) redirect("/login?next=/admin/reviews");
  if (!me.data.permissions.includes("catalogue:manage")) redirect("/admin?denied=reviews");

  const params = await searchParams;
  const status = params.status ?? "";
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";

  let data: ReviewsResponse;
  try {
    data = await serverApi<ReviewsResponse>(`/api/admin/reviews${qs}`);
  } catch (error) {
    if (error instanceof ServerApiError && (error.status === 401 || error.status === 403)) {
      redirect("/login?next=/admin/reviews");
    }
    throw error;
  }

  return (
    <AdminReviewsClient
      initialReviews={data.reviews}
      counts={data.counts}
      activeStatus={status}
    />
  );
}
