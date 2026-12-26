"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiJson, ApiError } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { NotificationItem } from "@/lib/commerce-types";

export default function NotificationsClient({
  initial,
  initialUnread,
}: {
  initial: NotificationItem[];
  initialUnread: number;
}) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [unread, setUnread] = useState(initialUnread);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function markRead(id: string) {
    setBusy(id);
    setError(null);
    try {
      await apiJson(`/api/notifications/${id}/read`, { method: "POST" });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
      setUnread((count) => Math.max(0, count - 1));
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update the notification.");
    } finally {
      setBusy(null);
    }
  }

  async function markAll() {
    setBusy("all");
    setError(null);
    try {
      await apiJson("/api/notifications/read-all", { method: "POST" });
      setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
      setUnread(0);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update notifications.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {unread > 0 ? `${unread} unread notification${unread === 1 ? "" : "s"}` : "You are all caught up."}
        </p>
        <button
          type="button"
          disabled={busy !== null || unread === 0}
          onClick={() => void markAll()}
          className="btn-secondary text-sm"
        >
          Mark all as read
        </button>
      </div>
      {error && <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {items.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-500">No notifications yet.</div>
      ) : (
        <ul className="card divide-y divide-slate-100">
          {items.map((n) => (
            <li
              key={n.id}
              className={`flex items-start justify-between gap-4 p-4 ${n.readAt ? "" : "bg-orange-50/50"}`}
            >
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  {!n.readAt && <span className="h-2 w-2 shrink-0 rounded-full bg-orange-500" />}
                  {n.title}
                </p>
                <p className="mt-1 text-sm text-slate-600">{n.body}</p>
                <p className="mt-1 text-xs text-slate-400">{formatDate(n.createdAt)}</p>
              </div>
              {!n.readAt && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void markRead(n.id)}
                  className="shrink-0 text-xs font-semibold text-orange-600 hover:text-orange-700"
                >
                  {busy === n.id ? "..." : "Mark read"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
