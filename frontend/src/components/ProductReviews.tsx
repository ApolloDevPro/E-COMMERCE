"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError, apiJson } from "@/lib/api";
import type { ReviewEligibility, ReviewView } from "@/lib/types";

function Stars({ value }: { value: number }) {
  return (
    <span className="text-amber-500" aria-label={`${value} out of 5 stars`}>
      {"\u2605".repeat(value)}
      {"\u2606".repeat(5 - value)}
    </span>
  );
}

export default function ProductReviews({
  slug,
  initialReviews,
}: {
  slug: string;
  initialReviews: ReviewView[];
}) {
  const [reviews, setReviews] = useState<ReviewView[]>(initialReviews);
  const [eligibility, setEligibility] = useState<ReviewEligibility | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [videos, setVideos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("Spam or promotional");
  const [reportDetails, setReportDetails] = useState("");

  const loadEligibility = useCallback(async () => {
    try {
      const result = await apiJson<ReviewEligibility>(
        `/api/products/${encodeURIComponent(slug)}/review-eligibility`,
      );
      setSignedIn(true);
      setEligibility(result);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setSignedIn(false);
      }
    }
  }, [slug]);

  useEffect(() => {
    let active = true;
    apiJson<ReviewEligibility>(
      `/api/products/${encodeURIComponent(slug)}/review-eligibility`,
    )
      .then((result) => {
        if (!active) return;
        setSignedIn(true);
        setEligibility(result);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setSignedIn(false);
        }
      });
    return () => {
      active = false;
    };
  }, [slug]);

  async function uploadFile(file: File, kind: "image" | "video") {
    const form = new FormData();
    form.append("file", file);
    const result = await apiJson<{ url: string }>("/api/reviews/upload", {
      method: "POST",
      body: form,
    });
    if (kind === "image") setImages((prev) => [...prev, result.url].slice(0, 5));
    else setVideos((prev) => [...prev, result.url].slice(0, 2));
  }

  async function handleUpload(files: FileList | null, kind: "image" | "video") {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of Array.from(files)) await uploadFile(file, kind);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await apiJson(`/api/products/${encodeURIComponent(slug)}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating,
          title: title || null,
          body,
          images,
          videos,
        }),
      });
      setMessage(
        "Thank you! Your review was submitted and will appear once our team approves it.",
      );
      setTitle("");
      setBody("");
      setImages([]);
      setVideos([]);
      await loadEligibility();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit your review");
    } finally {
      setBusy(false);
    }
  }

  async function handleHelpful(reviewId: string) {
    try {
      const result = await apiJson<{ helpful: boolean; helpfulCount: number }>(
        `/api/reviews/${reviewId}/helpful`,
        { method: "POST" },
      );
      setReviews((prev) =>
        prev.map((r) =>
          r.id === reviewId
            ? { ...r, helpfulCount: result.helpfulCount, helpfulByMe: result.helpful }
            : r,
        ),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not record your vote");
    }
  }

  async function submitReport(reviewId: string) {
    setError(null);
    try {
      await apiJson(`/api/reviews/${reviewId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reportReason, details: reportDetails || null }),
      });
      setReporting(null);
      setReportDetails("");
      setMessage("Thanks. Our moderation team will review this report.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit report");
    }
  }

  const already = eligibility?.alreadyReviewed;
  const canSubmit = signedIn && eligibility?.eligible && !already;

  return (
    <div className="mt-3 space-y-5">
      <div className="card p-4">
        <h3 className="text-sm font-semibold text-slate-900">Write a review</h3>
        {signedIn === false && (
          <p className="mt-2 text-sm text-slate-500">
            <Link href="/login" className="font-semibold text-orange-600 hover:underline">Sign in</Link>{" "}
            to write a review.
          </p>
        )}
        {signedIn && already && (
          <p className="mt-2 text-sm text-slate-600">
            You already reviewed this product ({already.status.toLowerCase()}). You can edit it from{" "}
            <Link href="/account" className="font-semibold text-orange-600 hover:underline">your account</Link>.
          </p>
        )}
        {signedIn && eligibility && !eligibility.eligible && !already && (
          <p className="mt-2 text-sm text-slate-500">
            Only customers who purchased this product can review it.
          </p>
        )}
        {canSubmit && (
          <form onSubmit={handleSubmit} className="mt-3 space-y-3">
            <div className="flex items-center gap-2">
              <label htmlFor="review-rating" className="text-sm font-medium text-slate-700">Rating</label>
              <select
                id="review-rating"
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-2 py-1 text-sm"
              >
                {[5, 4, 3, 2, 1].map((value) => (
                  <option key={value} value={value}>
                    {value} star{value === 1 ? "" : "s"}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Review title (optional)"
              maxLength={120}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
              minLength={3}
              rows={3}
              placeholder="Share your experience with this product..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-slate-600">
                Add photos (max 5, up to 5 MB each)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  onChange={(e) => {
                    void handleUpload(e.target.files, "image");
                    e.target.value = "";
                  }}
                  className="mt-1 block w-full text-xs"
                />
              </label>
              <label className="block text-xs font-medium text-slate-600">
                Add video (max 2, up to 20 MB each)
                <input
                  type="file"
                  accept="video/mp4,video/webm"
                  multiple
                  onChange={(e) => {
                    void handleUpload(e.target.files, "video");
                    e.target.value = "";
                  }}
                  className="mt-1 block w-full text-xs"
                />
              </label>
            </div>
            {uploading && <p className="text-xs text-slate-500">Uploading media...</p>}
            {(images.length > 0 || videos.length > 0) && (
              <div className="flex flex-wrap gap-2">
                {images.map((url) => (
                  <div key={url} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="Review upload" className="h-16 w-16 rounded-lg object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((u) => u !== url))}
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-xs text-white"
                      aria-label="Remove photo"
                    >
                      ×
                    </button>
                  </div>
                ))}
                {videos.map((url) => (
                  <div key={url} className="relative">
                    <video src={url} className="h-16 w-24 rounded-lg object-cover" muted />
                    <button
                      type="button"
                      onClick={() => setVideos((prev) => prev.filter((u) => u !== url))}
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-xs text-white"
                      aria-label="Remove video"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <button type="submit" disabled={busy || uploading} className="btn-primary text-sm disabled:opacity-60">
              {busy ? "Submitting..." : "Submit review"}
            </button>
          </form>
        )}
      </div>

      {message && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {reviews.length === 0 ? (
        <p className="text-sm text-slate-500">There are no approved reviews for this product yet.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {reviews.map((review) => (
            <article key={review.id} className="card p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-900">
                  {review.author}
                  {review.verifiedPurchase && (
                    <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                      Verified purchase
                    </span>
                  )}
                </span>
                <span className="text-xs text-slate-400">
                  {new Date(review.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </span>
              </div>
              <p className="mt-1"><Stars value={review.rating} /></p>
              {review.title && <p className="mt-1 text-sm font-semibold text-slate-800">{review.title}</p>}
              <p className="mt-1 whitespace-pre-line text-sm text-slate-600">{review.body}</p>
              {(review.images?.length > 0 || review.videos?.length > 0) && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {review.images?.map((url) => (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img key={url} src={url} alt="Review photo" className="h-16 w-16 rounded-lg object-cover" />
                  ))}
                  {review.videos?.map((url) => (
                    <video key={url} src={url} controls className="h-20 w-32 rounded-lg bg-black object-cover" />
                  ))}
                </div>
              )}
              {review.adminReply && (
                <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <p className="font-semibold text-slate-800">Store response</p>
                  <p className="mt-0.5">{review.adminReply}</p>
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    if (!signedIn) {
                      setError("Sign in to mark reviews as helpful");
                      return;
                    }
                    void handleHelpful(review.id);
                  }}
                  className={`rounded-full border px-3 py-1 font-medium ${
                    review.helpfulByMe
                      ? "border-orange-300 bg-orange-50 text-orange-700"
                      : "border-slate-200 text-slate-600 hover:border-orange-300"
                  }`}
                >
                  Helpful ({review.helpfulCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!signedIn) {
                      setError("Sign in to report a review");
                      return;
                    }
                    setReporting(reporting === review.id ? null : review.id);
                  }}
                  className="text-slate-400 hover:text-red-600"
                >
                  Report
                </button>
              </div>
              {reporting === review.id && (
                <div className="mt-2 space-y-2 rounded-lg border border-slate-200 p-2 text-xs">
                  <select
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    className="w-full rounded border border-slate-300 px-2 py-1"
                  >
                    <option>Spam or promotional</option>
                    <option>Offensive language</option>
                    <option>Misleading or fake review</option>
                    <option>Personal information shared</option>
                    <option>Other</option>
                  </select>
                  <textarea
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    rows={2}
                    placeholder="Additional details (optional)"
                    className="w-full rounded border border-slate-300 px-2 py-1"
                  />
                  <button
                    type="button"
                    onClick={() => void submitReport(review.id)}
                    className="rounded-lg bg-red-600 px-3 py-1 font-semibold text-white"
                  >
                    Submit report
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
