import Link from "next/link";
import { notFound } from "next/navigation";
import { serverApi } from "@/lib/server-api";
import { ServerApiError } from "@/lib/server-api";
import type { SharedWishlist } from "@/lib/types";
import { formatMoney } from "@/lib/format";

export const metadata = { title: "Shared wishlist" };
export const dynamic = "force-dynamic";

export default async function SharedWishlistPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  let wishlist: SharedWishlist;
  try {
    wishlist = await serverApi<SharedWishlist>(`/api/wishlists/shared/${encodeURIComponent(token)}`);
  } catch (error) {
    if (error instanceof ServerApiError && error.status === 404) notFound();
    throw error;
  }

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-orange-600">
        Shared wishlist
      </p>
      <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">{wishlist.name}</h1>
      <p className="mt-1 text-sm text-slate-500">
        Shared by {wishlist.sharedBy} &middot; {wishlist.items.length} item
        {wishlist.items.length === 1 ? "" : "s"}
      </p>

      {wishlist.items.length === 0 ? (
        <div className="card mt-6 p-8 text-center text-sm text-slate-500">
          This wishlist does not have any available products right now.
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {wishlist.items.map((item) => {
            const p = item.product;
            return (
              <Link
                key={item.id}
                href={`/products/${p.slug}`}
                className="card group flex flex-col overflow-hidden"
              >
                <div className="aspect-[4/3] bg-slate-100">
                  {p.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.image.url}
                      alt={p.image.alt ?? p.name}
                      className="h-full w-full object-cover transition group-hover:scale-105"
                    />
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h2 className="text-sm font-semibold text-slate-900 group-hover:text-orange-600">
                    {p.name}
                  </h2>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-bold text-slate-900">
                      {formatMoney(p.currentPrice, p.currency)}
                    </span>
                    {p.discountPrice && p.discountPrice < p.price && (
                      <span className="text-xs text-slate-400 line-through">
                        {formatMoney(p.price, p.currency)}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{p.inStock ? "In stock" : "Out of stock"}</p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
