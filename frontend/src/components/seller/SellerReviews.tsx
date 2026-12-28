"use client";

import { apiJson } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useCallback, useEffect, useState } from "react";
import { Banner, errMessage } from "./ui";
import type { SellerReviewsResponse } from "./types";

const REVIEW_STATUS_BADGE: Record<string, string> = {
  APPROVED: "bg-emerald-100 text-emerald-700",
  PENDING: "bg-amber-100 text-amber-800",
  REJECTED: "bg-red-100 text-red-700",
};

export default function SellerReviews() {
  const [data, setData] = useState<SellerReviewsResponse | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(
        await apiJson<SellerReviewsResponse>(`/api/seller/reviews?page=${page}&pageSize=10`),
      );
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return <p className="text-sm text-slate-500">Loading reviews…</p>;
  }
  if (error && !data) {
    return <Banner tone="error">{error}</Banner>;
  }
  if (!data) return null;

  const maxCount = Math.max(1, ...Object.values(data.stats.distribution));

  return (
    <div className="space-y-5">
      {error && <Banner tone="error">{error}</Banner>}

      <section className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Customer ratings</h2>
            <p className="mt-1 text-3xl font-bold text-slate-900">
              {data.stats.count > 0 ? data.stats.average.toFixed(1) : "—"}
              <span className="text-sm font-medium text-slate-400"> / 5</span>
            </p>
            <p className="text-xs text-slate-500">
              Based on {data.stats.count} approved review{data.stats.count === 1 ? "" : "s"}
            </p>
          </div>
          <div className="min-w-56 flex-1 space-y-1">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = data.stats.distribution[String(star)] ?? 0;
              return (
                <div key={star} className="flex items-center gap-2 text-xs text-slate-600">
                  <span className="w-8">{star} star</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-orange-400"
                      style={{ width: `${(count / maxCount) * 100}%` }}
                    />
                  </div>
                  <span className="w-8 text-right">{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {data.items.length === 0 ? (
        <div className="card p-6 text-sm text-slate-500">
          No reviews yet. Reviews appear here once customers rate your delivered products.
        </div>
      ) : (
        <div className="space-y-3">
          {data.items.map((review) => (
            <article key={review.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {review.rating} / 5 ·{" "}
                    <a
                      href={`/products/${review.product.slug}`}
                      className="font-medium text-orange-600 hover:text-orange-700"
                    >
                      {review.product.name}
                    </a>
                  </p>
                  <p className="text-xs text-slate-500">
                    {review.customer} · {formatDate(review.createdAt)}
                    {review.verifiedPurchase ? " · Verified purchase" : ""}
                  </p>
                </div>
                <span
                  className={`badge ${REVIEW_STATUS_BADGE[review.status] ?? "bg-slate-100 text-slate-700"}`}
                >
                  {review.status.toLowerCase()}
                </span>
              </div>
              {review.title && (
                <h3 className="mt-2 text-sm font-bold text-slate-800">{review.title}</h3>
              )}
              <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{review.body}</p>
              {review.adminReply && (
                <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">ShopKart reply: </span>
                  {review.adminReply}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {data.totalPages > 1 && (
        <div className="flex items-center justify-between gap-2 text-sm">
          <button
            type="button"
            className="btn-secondary"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span className="text-xs text-slate-500">
            Page {page} of {data.totalPages}
          </span>
          <button
            type="button"
            className="btn-secondary"
            disabled={page >= data.totalPages}
            onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
