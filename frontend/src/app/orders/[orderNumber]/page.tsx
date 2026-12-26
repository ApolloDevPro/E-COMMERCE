import Link from "next/link";
import { redirect } from "next/navigation";
import OrderDetailClient from "@/components/OrderDetailClient";
import { serverApiSafe } from "@/lib/server-api";
import type { OrderView } from "@/lib/commerce-types";

export const metadata = { title: "Order details" };
export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orderNumber } = await params;
  const query = await searchParams;
  const rawToken = query.token;
  const token = typeof rawToken === "string" && rawToken.length > 0 ? rawToken : null;
  const number = decodeURIComponent(orderNumber);

  const me = await serverApiSafe<{ status: string }>("/api/me");
  const authed = me.ok && me.data.status === "ACTIVE";

  if (!authed && !token) {
    redirect(`/orders/track?orderNumber=${encodeURIComponent(number)}`);
  }

  const result = authed
    ? await serverApiSafe<OrderView>(`/api/orders/${encodeURIComponent(number)}`)
    : await serverApiSafe<OrderView>(
        `/api/orders/track/${encodeURIComponent(number)}?token=${encodeURIComponent(token ?? "")}`,
      );

  if (!result.ok) {
    return (
      <div className="card mx-auto max-w-lg p-6 text-center">
        <h1 className="text-lg font-bold text-slate-900">We could not load this order</h1>
        <p className="mt-2 text-sm text-slate-600">{result.message}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Link href={`/orders/track?orderNumber=${encodeURIComponent(number)}`} className="btn-primary text-sm">
            Verify and track order
          </Link>
          <Link href="/login?next=/orders" className="btn-secondary text-sm">
            Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <OrderDetailClient initial={result.data} token={token} authed={authed} />
  );
}
