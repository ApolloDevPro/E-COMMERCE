"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiJson } from "@/lib/api";
import { formatDate } from "@/lib/format";

export type AdminReviewRow = {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  product: { id: string; name: string; slug: string };
  user: { id: string; fullName: string; email: string | null };
};

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  APPROVED: "bg-emerald-100 text-emerald-700",
  REJECTED: "bg-red-100 text-red-700",
};

export default function AdminReviewsClient({
  initialReviews,
  counts,
  activeStatus,
}: {
  initialReviews: AdminReviewRow[];
  counts: Record<string, number>;
  activeStatus: string;
}) {
  const router = useRouter();
  const [prevInitial, setPrevInitial] = useState(initialReviews);
  const [reviews, setReviews] = useState<AdminReviewRow[]>(initialReviews);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  if (prevInitial !== initialReviews) {
    setPrevInitial(initialReviews);
    setReviews(initialReviews);
  }

  async function moderate(review: AdminReviewRow, status: AdminReviewRow["status"]) {
    setBusyId(review.id);
    setBanner(null);
    try {
      await apiJson(`/api/admin/reviews/${review.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      setReviews((prev) =>
        prev.map((r) => (r.id === review.id ? { ...r, status } : r)),
      );
      setBanner({
        kind: "ok",
        text: `Marked review on "${review.product.name}" as ${status}.`,
      });
      router.refresh();
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Update failed" });
    } finally {
      setBusyId(null);
    }
  }

  async function remove(review: AdminReviewRow) {
    if (!window.confirm("Delete this review permanently?")) return;
    setBusyId(review.id);
    setBanner(null);
    try {
      await apiJson(`/api/admin/reviews/${review.id}`, { method: "DELETE" });
      setReviews((prev) => prev.filter((r) => r.id !== review.id));
      setBanner({ kind: "ok", text: "Review deleted and product rating recalculated." });
      router.refresh();
    } catch (err) {
      setBanner({ kind: "err", text: err instanceof Error ? err.message : "Delete failed" });
    } finally {
      setBusyId(null);
    }
  }

  const tabs = [
    { key: "", label: "All", count: (counts.PENDING ?? 0) + (counts.APPROVED ?? 0) + (counts.REJECTED ?? 0) },
    { key: "PENDING", label: "Pending", count: counts.PENDING ?? 0 },
    { key: "APPROVED", label: "Approved", count: counts.APPROVED ?? 0 },
    { key: "REJECTED", label: "Rejected", count: counts.REJECTED ?? 0 },
  ];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">Trust &amp; Quality</p>
        <h1 className="text-2xl font-bold text-slate-900">Review Moderation</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Approve or reject customer reviews. Product ratings recalculate automatically.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const active = activeStatus === tab.key;
          return (
            <Link
              key={tab.label}
              href={tab.key ? `/admin/reviews?status=${tab.key}` : "/admin/reviews"}
              className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${
                active
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              }`}
            >
              <span>{tab.label}</span>
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>
                {tab.count}
              </span>
            </Link>
          );
        })}
      </div>

      {banner && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            banner.kind === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="ml-4 font-bold opacity-70 hover:opacity-100">
            &times;
          </button>
        </div>
      )}

      <div className="space-y-3">
        {reviews.length === 0 && (
          <div className="card px-6 py-10 text-center text-sm text-slate-500">
            No reviews found for this filter.
          </div>
        )}
        {reviews.map((review) => {
          const busy = busyId === review.id;
          return (
            <div key={review.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-amber-500" aria-label={`${review.rating} out of 5`}>
                      {"★".repeat(review.rating)}
                      {"☆".repeat(5 - review.rating)}
                    </span>
                    <span className={`badge ${STATUS_STYLES[review.status] ?? "bg-slate-100 text-slate-600"}`}>
                      {review.status}
                    </span>
                    <span className="text-xs text-slate-400">{formatDate(review.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {review.title || "Customer review"}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{review.body}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    By <strong className="text-slate-700">{review.user.fullName}</strong>
                    {review.user.email ? ` (${review.user.email})` : ""} on{" "}
                    <Link
                      href={`/products/${review.product.slug}`}
                      target="_blank"
                      className="font-semibold text-orange-600 hover:underline"
                    >
                      {review.product.name}
                    </Link>
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {review.status !== "APPROVED" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => moderate(review, "APPROVED")}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      Approve
                    </button>
                  )}
                  {review.status !== "REJECTED" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => moderate(review, "REJECTED")}
                      className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                    >
                      Reject
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => remove(review)}
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-60"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
