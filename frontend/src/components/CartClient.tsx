"use client";

import { apiFetch } from "@/lib/api";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatMoney } from "@/lib/format";
import type { CartItemView, CartView } from "@/lib/types";

function optionsText(item: CartItemView): string {
  const parts = [
    item.options.size,
    item.options.color,
    item.options.model,
    item.options.material,
    item.options.storageCapacity,
  ].filter(Boolean);
  return parts.join(" / ");
}

export default function CartClient({ initial }: { initial: CartView }) {
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [coupon, setCoupon] = useState("");

  async function run(
    key: string,
    url: string,
    init?: RequestInit,
    successMessage?: string,
  ): Promise<boolean> {
    setBusy(key);
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch(url, init);
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error?.message ?? "Something went wrong");
        return false;
      }
      if (json.data && Array.isArray(json.data.items)) setView(json.data as CartView);
      if (successMessage) setMessage(successMessage);
      router.refresh();
      return true;
    } catch {
      setError("Network error. Please try again.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function updateQuantity(item: CartItemView, next: number) {
    if (!Number.isInteger(next) || next < 1) return;
    await run(`qty-${item.id}`, `/api/cart/items/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity: next }),
    });
  }

  async function applyCoupon(event: FormEvent) {
    event.preventDefault();
    const applied = await run(
      "coupon",
      "/api/cart/coupon",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: coupon }),
      },
      "Coupon applied.",
    );
    if (applied) setCoupon("");
  }

  const { summary } = view;
  const currency = "UGX";

  function renderItem(item: CartItemView, saved: boolean) {
    const options = optionsText(item);
    const keyPrefix = busy?.endsWith(item.id) ? busy : "";
    return (
      <li key={item.id} className="flex gap-3 p-3 sm:gap-4 sm:p-4">
        <Link
          href={`/products/${item.productSlug}`}
          className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-slate-100 sm:h-24 sm:w-24"
        >
          {item.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.image} alt={item.productName} className="h-full w-full object-cover" />
          ) : null}
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
            <div className="min-w-0">
              <Link
                href={`/products/${item.productSlug}`}
                className="break-words font-semibold text-slate-900 hover:text-orange-600"
              >
                {item.productName}
              </Link>
              <p className="text-xs text-slate-500">
                {item.variantTitle !== "Default" && <span>{item.variantTitle} &middot; </span>}
                {options && <span>{options} &middot; </span>}
                SKU {item.sku}
              </p>
            </div>
            <p className="font-bold text-slate-900">{formatMoney(item.lineTotal, currency)}</p>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{formatMoney(item.unitPrice, currency)} each</span>
            {item.originalPrice > item.unitPrice && (
              <span className="line-through">{formatMoney(item.originalPrice, currency)}</span>
            )}
            {!saved && item.stockWarning && (
              <span className="badge bg-amber-100 text-amber-800">{item.stockWarning}</span>
            )}
          </div>

          {!saved && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor={`qty-${item.id}`}>
                Quantity
              </label>
              <input
                id={`qty-${item.id}`}
                type="number"
                min={1}
                max={Math.max(1, item.maxQuantity)}
                value={item.quantity}
                disabled={!item.available || busy !== null}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed)) void updateQuantity(item, parsed);
                }}
                className="input w-20 py-1"
              />
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  run(
                    `save-${item.id}`,
                    `/api/cart/items/${item.id}/save-for-later`,
                    { method: "POST" },
                    "Saved for later.",
                  )
                }
                className="btn-secondary px-3 py-1 text-xs"
              >
                Save for later
              </button>
              <button
                type="button"
                disabled={busy !== null || keyPrefix === item.id}
                onClick={() =>
                  run(
                    `remove-${item.id}`,
                    `/api/cart/items/${item.id}`,
                    { method: "DELETE" },
                    "Item removed.",
                  )
                }
                className="text-xs font-medium text-red-600 hover:text-red-700"
              >
                Remove
              </button>
            </div>
          )}
          {saved && (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  run(
                    `move-${item.id}`,
                    `/api/cart/items/${item.id}/move-to-cart`,
                    { method: "POST" },
                    "Moved to cart.",
                  )
                }
                className="btn-secondary px-3 py-1 text-xs"
              >
                Move to cart
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  run(
                    `remove-${item.id}`,
                    `/api/cart/items/${item.id}`,
                    { method: "DELETE" },
                    "Item removed.",
                  )
                }
                className="text-xs font-medium text-red-600 hover:text-red-700"
              >
                Remove
              </button>
            </div>
          )}
        </div>
      </li>
    );
  }

  return (
    <div className="grid gap-6 sm:gap-8 lg:grid-cols-3">
      <div className="space-y-4 sm:space-y-6 lg:col-span-2">
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {message && (
          <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>
        )}

        {view.items.length === 0 && view.savedItems.length === 0 ? (
          <div className="card p-8 text-center">
            <h2 className="text-lg font-semibold text-slate-900">Your cart is empty</h2>
            <p className="mt-1 text-sm text-slate-500">
              Browse the catalogue and add something you love.
            </p>
            <Link href="/shop" className="btn-primary mt-4 inline-flex">
              Start shopping
            </Link>
          </div>
        ) : (
          <>
            {view.items.length > 0 && (
              <section className="card overflow-hidden">
                <ul className="divide-y divide-slate-100">
                  {view.items.map((item) => renderItem(item, false))}
                </ul>
              </section>
            )}
            {view.savedItems.length > 0 && (
              <section>
                <h2 className="mb-2 text-lg font-semibold text-slate-900">
                  Saved for later ({view.savedItems.length})
                </h2>
                <div className="card overflow-hidden">
                  <ul className="divide-y divide-slate-100">
                    {view.savedItems.map((item) => renderItem(item, true))}
                  </ul>
                </div>
              </section>
            )}
          </>
        )}
      </div>

      <aside className="lg:sticky lg:top-32 lg:self-start">
        <div className="card p-4 sm:p-5">
          <h2 className="text-lg font-bold text-slate-900">Order summary</h2>

          {view.items.length > 0 && (
            <div className="mt-4">
              {view.coupon ? (
                <div
                  className={`flex items-center justify-between gap-2 rounded-lg p-2 text-sm ${
                    view.coupon.valid
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-red-50 text-red-700"
                  }`}
                >
                  <span>
                    Coupon <strong>{view.coupon.code}</strong>
                    {view.coupon.message ? ` \u2014 ${view.coupon.message}` : " applied"}
                  </span>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() =>
                      run("coupon-remove", "/api/cart/coupon", { method: "DELETE" })
                    }
                    className="text-xs font-semibold underline"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <form onSubmit={applyCoupon} className="flex gap-2">
                  <label htmlFor="coupon" className="sr-only">
                    Coupon code
                  </label>
                  <input
                    id="coupon"
                    value={coupon}
                    onChange={(e) => setCoupon(e.target.value)}
                    placeholder="Coupon code"
                    className="input"
                    required
                  />
                  <button
                    type="submit"
                    disabled={busy !== null}
                    className="btn-secondary shrink-0"
                  >
                    Apply
                  </button>
                </form>
              )}
              {summary.couponMessage && !view.coupon?.valid && (
                <p className="mt-1 text-xs text-amber-700">{summary.couponMessage}</p>
              )}
            </div>
          )}

          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600">Items ({summary.itemCount})</dt>
              <dd className="font-medium">{formatMoney(summary.subtotal, currency)}</dd>
            </div>
            {summary.catalogSavings > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>Catalogue savings</dt>
                <dd>&minus;{formatMoney(summary.catalogSavings, currency)}</dd>
              </div>
            )}
            {summary.couponDiscount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <dt>
                  Coupon discount
                  {summary.couponCode ? ` (${summary.couponCode})` : ""}
                </dt>
                <dd>&minus;{formatMoney(summary.couponDiscount, currency)}</dd>
              </div>
            )}
            {summary.tax > 0 && (
              <div className="flex justify-between">
                <dt className="text-slate-600">Tax</dt>
                <dd>{formatMoney(summary.tax, currency)}</dd>
              </div>
            )}
            {/* fix #15: label was "Subtotal" but value is grandTotal */}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold">
              <dt>Total</dt>
              <dd>{formatMoney(summary.grandTotal, currency)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-slate-500">
            Delivery fees are calculated at checkout based on your district.
          </p>

          {view.summary.hasIssues && (
            <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
              Some items have stock or coupon issues. Adjust your cart before checkout.
            </p>
          )}

          {view.items.length > 0 ? (
            <Link href="/checkout" className="btn-primary mt-4 flex w-full justify-center">
              Proceed to checkout
            </Link>
          ) : (
            <button type="button" disabled className="btn-primary mt-4 w-full">
              Proceed to checkout
            </button>
          )}
          <button
            type="button"
            disabled={
              busy !== null ||
              (view.items.length === 0 && view.savedItems.length === 0)
            }
            onClick={() => run("clear", "/api/cart", { method: "DELETE" }, "Cart cleared.")}
            className="btn-secondary mt-2 w-full"
          >
            Clear cart
          </button>
          {view.items.length > 0 && (
            <Link
              href="/shop"
              className="mt-3 block text-center text-sm text-orange-600 hover:text-orange-700"
            >
              Continue shopping
            </Link>
          )}
        </div>
      </aside>
    </div>
  );
}
