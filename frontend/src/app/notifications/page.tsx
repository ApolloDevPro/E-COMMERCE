import { redirect } from "next/navigation";
import NotificationsClient from "@/components/NotificationsClient";
import { serverApiSafe } from "@/lib/server-api";
import type { NotificationItem } from "@/lib/commerce-types";

export const metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const me = await serverApiSafe<{ status: string }>("/api/me");
  if (!me.ok) redirect("/login?next=/notifications");

  const result = await serverApiSafe<{ items: NotificationItem[]; unreadCount: number }>(
    "/api/notifications",
  );

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold text-slate-900 sm:text-3xl">Notifications</h1>
      <p className="mb-6 text-sm text-slate-500">Order updates, payment confirmations and support replies.</p>
      {!result.ok ? (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{result.message}</p>
      ) : (
        <NotificationsClient initial={result.data.items} initialUnread={result.data.unreadCount} />
      )}
    </div>
  );
}
